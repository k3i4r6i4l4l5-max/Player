import re
import http.client
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import threading
import unittest

spec = importlib.util.spec_from_file_location('player_server', Path(__file__).resolve().parents[1] / 'server.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class LibraryIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='player-test-', dir=Path(__file__).resolve().parent)
        assert Path(self.temp.name).resolve().parent == Path(__file__).resolve().parent
        self.server = module.make_server(0, self.temp.name)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()
        self.temp.cleanup()

    def request(self, path, data=None, method='POST', headers=None):
        connection = http.client.HTTPConnection('127.0.0.1', self.server.server_port)
        body = json.dumps(data).encode() if isinstance(data, dict) else data
        request_headers = {'X-Player-Request': '1', **(headers or {})}
        connection.request(method, path, body, request_headers)
        response = connection.getresponse()
        status, content, result_headers = response.status, response.read(), dict(response.getheaders())
        connection.close()
        return status, content, result_headers

    def post(self, path, data):
        status, body, _ = self.request(path, data)
        self.assertEqual(status, 200, body)
        return json.loads(body)

    def test_download_routes(self):
        path = '/api/downloads/'
        self.assertEqual(self.request(path + 'preview', {'url': 'http://localhost/'})[0], 400)
        self.assertEqual(self.request(path + 'start', {}, headers={'Origin': 'https://example.org'})[0], 403)
        self.assertEqual(self.request(path + 'status', {'id': 'missing'})[0], 404)
        self.server.downloads.jobs['abc'] = {'id': 'abc', 'state': 'loading'}
        self.assertEqual(self.post(path + 'status', {'id': 'abc'})['state'], 'loading')

    def test_launcher_avoids_an_occupied_port(self):
        with tempfile.TemporaryDirectory() as other:
            with module.make_server(self.server.server_port, other, fallback=True) as second:
                self.assertNotEqual(self.server.server_port, second.server_port)

    def test_production_bundle_and_cache(self):
        status, page, headers = self.request('/', method='GET')
        self.assertEqual(status, 200)
        self.assertEqual(headers['Cache-Control'], 'no-store')
        self.assertIn(b'<title>Lado</title>', page)
        assets = re.findall(rb'(?:href|src)="\.(/assets/[^"]+)"', page)
        for extension in (b'.js', b'.css'):
            self.assertTrue(any(asset.endswith(extension) for asset in assets))
        for asset in assets:
            status, _, headers = self.request(asset.decode() + '?v=check', method='GET')
            self.assertEqual(status, 200)
            self.assertEqual(headers['Cache-Control'], 'no-store')
        for path in ('/server.py', '/src/main.tsx', '/vendor/three/three-r128.min.js'):
            self.assertEqual(self.request(path, method='GET')[0], 404)

    def test_album_metadata_survives_reload_and_partial_edit(self):
        data = self.post('/api/albums', {'title': 'Notes', 'tags': ['live', ' live ', 'demo'], 'description': 'Session'})
        self.post('/api/albums/edit', {'albumId': data['albumId'], 'title': 'Edited'})
        album = module.Library(self.temp.name).album(data['albumId'])
        self.assertEqual(album['tags'], ['live', 'demo'])
        self.assertEqual(album['description'], 'Session')
        self.assertEqual(album['tracks'], [])

    def test_download_destination_removed(self):
        library = self.server.library
        album_id = library.create({'title': 'Temporary'})['id']
        library.delete_album(album_id)
        self.assertEqual(self.request('/api/downloads/start', {'albumId': album_id})[0], 400)
        output = library.root / 'test.mp3'
        output.write_bytes(b'audio')
        track, destination = library.register_download(output, {'title': 'Fallback'}, album_id)
        self.assertEqual(destination, 'loose')
        self.assertEqual(library.media(track['id']).read_bytes(), b'audio')

    def test_unassigned_tracks(self):
        library = self.server.library
        folder = library.root / 'downloads'
        folder.mkdir()
        (folder / '0123456789A.m4a').write_bytes(b'old')
        old = self.post('/api/bootstrap', {'albums': []})['unassigned'][0]
        self.assertTrue(library.has_download('0123456789A', 'm4a'))
        track = self.post('/api/upload/loose?name=My%20Song.mp3', b'new')['unassigned'][-1]
        self.assertEqual(track['title'], 'My Song')
        self.assertEqual(self.request(track['url'], method='GET')[1], b'new')
        album = self.post('/api/albums', {'title': 'A'})['albumId']
        ids = [old['id'], track['id']]
        self.assertFalse(self.post('/api/move', {'trackIds': ids, 'targetAlbumId': album})['unassigned'])
        self.assertTrue(library.has_download('0123456789A', 'm4a'))
        self.post('/api/move', {'trackIds': ids, 'targetAlbumId': 'loose'})
        self.post('/api/tracks/edit', {'trackId': old['id'], 'title': 'Edited'})
        self.post('/api/tags', {'name': 'Test'})
        self.post('/api/tracks/tags', {'trackId': old['id'], 'tags': ['Test']})
        self.post('/api/tags/rename', {'old': 'Test', 'name': 'New'})
        restored = module.Library(library.root)
        restored.bootstrap([])
        self.assertEqual(len(restored.loose['tracks']), 2)
        self.assertEqual(restored.loose['tracks'][0]['tags'], ['New'])
        self.assertEqual(restored.loose['tracks'][0]['title'], 'Edited')
        self.assertEqual(restored.media(old['id']).read_bytes(), b'old')
        self.post('/api/tracks/delete', {'trackId': old['id']})
        self.assertFalse(library.has_download('0123456789A', 'm4a'))

    def test_track_actions_preserve_independent_copy(self):
        self.post('/api/bootstrap', {'albums': []})
        first, second = [self.post('/api/albums', {'title': name})['albumId'] for name in ('A', 'B')]
        data = self.post('/api/upload/' + first + '?name=test.mp3', b'audio')
        original = data['albums'][0]['tracks'][0]
        self.post('/api/tracks/edit', {'trackId': original['id'], 'title': 'New', 'artist': 'Artist'})
        data = self.post('/api/tracks/copy', {'trackId': original['id'], 'targetAlbumId': second})
        clone = data['albums'][1]['tracks'][0]
        self.assertNotEqual(original['id'], clone['id'])
        self.assertEqual((clone['title'], clone['artist']), ('New', 'Artist'))
        self.post('/api/move', {'trackIds': [clone['id']], 'targetAlbumId': first})
        self.post('/api/tracks/delete', {'trackId': original['id']})
        library = module.Library(self.temp.name)
        self.assertIsNone(library.media(original['id']))
        self.assertEqual(library.media(clone['id']).read_bytes(), b'audio')
        archived = next((Path(self.temp.name) / '.trash').rglob(original['filename']))
        self.assertEqual(archived.read_bytes(), b'audio')

    def test_create_upload_move_restart_and_seek(self):
        seed = [{'id': 'seed', 'title': 'Original / Album', 'artist': 'Artist', 'genre': 'Test',
                 'tracks': [{'id': 'custom_synth', 'type': 'procedural', 'title': 'Synth'}]}]
        data = self.post('/api/bootstrap', {'albums': seed})
        original = data['albums'][0]
        created = self.post('/api/albums', {'title': 'Новый / альбом', 'artist': 'Автор'})
        target = created['albumId']
        library = self.server.library
        self.assertTrue((library.folder(library.album(target)) / 'tracks').is_dir())
        self.assertTrue((library.folder(library.album(target)) / 'album.json').is_file())
        payload = b'RIFF' + bytes(range(256)) * 8
        data = self.post('/api/upload/' + original['id'] + '?name=Artist%20-%20Track.wav', payload)
        track = data['albums'][0]['tracks'][-1]
        old_path = library.media(track['id'])
        self.assertEqual(old_path.read_bytes(), payload)
        data = self.post('/api/move', {'trackIds': [track['id'], 'custom_synth'], 'targetAlbumId': target})
        self.assertFalse(old_path.exists())
        self.assertEqual(library.media(track['id']).read_bytes(), payload)
        self.assertEqual(len(library.album(target)['tracks']), 2)
        self.assertEqual(len(library.album(original['id'])['tracks']), 0)
        stable_url = track['url']
        status, body, headers = self.request(stable_url, method='GET', headers={'Range': 'bytes=4-15'})
        self.assertEqual(status, 206)
        self.assertEqual(body, payload[4:16])
        self.assertEqual(headers['Content-Range'], f'bytes 4-15/{len(payload)}')
        self.server.library = module.Library(self.temp.name)
        self.assertEqual(self.server.library.media(track['id']).read_bytes(), payload)
        again = self.post('/api/bootstrap', {'albums': seed})
        self.assertEqual(len(again['albums']), 2)
        status, body, _ = self.request(stable_url, method='GET', headers={'Range': 'bytes=-4'})
        self.assertEqual((status, body), (206, payload[-4:]))
        self.assertEqual(self.request(stable_url, method='GET', headers={'Range': 'bytes=9000-'})[0], 416)

    def test_tag_rename_preserves_assignments_and_rejects_collisions(self):
        self.post('/api/tags', {'name': 'Live'})
        self.post('/api/tags', {'name': 'Jazz'})
        for title in ['One', 'Two']:
            album_id = self.post('/api/albums', {'title': title, 'tags': ['Live']})['albumId']
            self.assertEqual(self.request('/api/upload/' + album_id + '?name=a.wav', b'RIFFdata')[0], 200)
            track = self.server.library.album(album_id)['tracks'][0]
            self.post('/api/tracks/tags', {'trackId': track['id'], 'tags': ['Jazz', 'Live']})
        for name in [' jazz ', ' ', 'x' * 49]:
            self.assertEqual(self.request('/api/tags/rename', {'old': 'Live', 'name': name})[0], 400)
        self.post('/api/tags/rename', {'old': 'Live', 'name': 'LIVE'})
        self.post('/api/tags/rename', {'old': 'LIVE', 'name': '  На   сцене '})
        library = module.Library(self.temp.name)
        self.assertEqual(library.tags, ['На сцене', 'Jazz'])
        for album in library.albums:
            self.assertEqual(album['tags'], ['На сцене'])
            self.assertEqual(album['tracks'][0]['tags'], ['Jazz', 'На сцене'])
            metadata = json.loads((library.folder(album) / 'album.json').read_text(encoding='utf8'))
            self.assertEqual(metadata['tags'], album['tags'])
            self.assertEqual(metadata['tracks'][0]['tags'], album['tracks'][0]['tags'])

    def test_album_covers_and_reusable_track_tags_survive_restart(self):
        prefix = 'data:image/jpeg;base64,'
        created = self.post('/api/albums', {'title': 'Square', 'cover': prefix + '/9j/4P/Z'})
        album_id = created['albumId']
        album = created['albums'][0]
        self.assertEqual(album['artist'], '')
        status, cover, headers = self.request(album['coverUrl'], method='GET')
        self.assertEqual((status, cover, headers['Content-Type']), (200, b'\xff\xd8\xff\xe0\xff\xd9', 'image/jpeg'))

        updated = self.post('/api/albums/edit', {'albumId': album_id, 'title': 'New name', 'artist': 'Artist'})
        self.assertEqual(updated['albums'][0]['coverUrl'], album['coverUrl'])
        self.assertEqual(self.request('/api/albums/edit', {
            'albumId': album_id, 'title': 'Unchanged', 'cover': prefix + 'not-a-cover',
        })[0], 400)
        self.assertEqual(self.server.library.album(album_id)['title'], 'New name')

        for name in ('One.wav', 'Two.wav'):
            status, _, _ = self.request('/api/upload/' + album_id + '?name=' + name, b'RIFFdata')
            self.assertEqual(status, 200)
        self.assertEqual(self.post('/api/tags', {'name': '  Мой   тег  '})['tag'], 'Мой тег')
        duplicate = self.post('/api/tags', {'name': 'мой тег'})
        self.assertEqual(duplicate['tags'], ['Мой тег'])
        for track in duplicate['albums'][0]['tracks']:
            self.post('/api/tracks/tags', {'trackId': track['id'], 'tags': ['Мой тег', 'Мой тег']})

        self.server.library = module.Library(self.temp.name)
        self.assertEqual(self.server.library.tags, ['Мой тег'])
        self.assertTrue(all(track['tags'] == ['Мой тег'] for track in self.server.library.album(album_id)['tracks']))
        self.post('/api/albums/edit', {'albumId': album_id, 'title': 'New name', 'cover': None})
        self.assertEqual(self.request(album['coverUrl'], method='GET')[0], 404)

    def test_invalid_move_does_not_change_library(self):
        self.post('/api/bootstrap', {'albums': [{'title': 'A', 'tracks': []}]})
        album = self.server.library.albums[0]
        status, _, _ = self.request('/api/move', {'trackIds': ['missing'], 'targetAlbumId': album['id']})
        self.assertEqual(status, 400)
        self.assertEqual(album['tracks'], [])
        self.assertEqual(self.request('/api/upload/' + album['id'] + '?name=bad.exe', b'bad')[0], 400)
        self.assertEqual(self.request('/library/library.json', method='GET')[0], 404)
        self.assertEqual(self.request('/api/albums', {'title': 'Bad'}, headers={'Origin': 'https://example.com'})[0], 403)

    def test_bootstrap_removes_saved_demos_and_preserves_uploaded_files(self):
        library = self.server.library
        demo = library.prepare({'title': 'CYBER VOID // VOL. 1', 'artist': 'Void Synthesizer',
                                'tracks': [{'id': 'synth_1', 'type': 'procedural'}]})
        mixed = library.prepare({'title': 'NEURAL HORIZON', 'artist': 'Quantum Drone', 'genre': 'Test',
                                 'tracks': [{'id': 'synth_2', 'type': 'procedural'}]})
        moved = library.prepare({'title': 'User album', 'artist': 'User',
                                 'tracks': [{'id': 'synth_3', 'type': 'procedural'}]})
        library.albums = [demo, mixed, moved]
        library.save()
        library.upload(mixed['id'], 'song.wav', io.BytesIO(b'RIFFdata'), 8)
        track = mixed['tracks'][-1]
        data = self.post('/api/bootstrap', {'albums': []})
        self.assertEqual([a['id'] for a in data['albums']], [mixed['id'], moved['id']])
        self.assertEqual(mixed['tracks'], [track])
        self.assertEqual(moved['tracks'], [])
        self.assertEqual(library.media(track['id']).read_bytes(), b'RIFFdata')
        restored = module.Library(self.temp.name)
        restored.bootstrap([])
        self.assertEqual(restored.albums, library.albums)

    def test_delete_album_archives_audio_and_persists_empty_library(self):
        self.post('/api/bootstrap', {'albums': [{'title': 'Album', 'artist': 'A', 'genre': 'Test', 'tracks': []}]})
        library = self.server.library
        album = library.albums[0]
        self.post('/api/upload/' + album['id'] + '?name=song.wav', b'RIFFdata')
        original_folder = library.folder(album)
        filename = album['tracks'][0]['filename']
        data = self.post('/api/albums/delete', {'albumId': album['id']})
        self.assertEqual(data['albums'], [])
        self.assertFalse(original_folder.exists())
        archives = list((Path(self.temp.name) / '.trash').iterdir())
        self.assertEqual(len(archives), 1)
        self.assertEqual((archives[0] / 'tracks' / filename).read_bytes(), b'RIFFdata')
        self.server.library = module.Library(self.temp.name)
        data = self.post('/api/bootstrap', {'albums': [{'title': 'Seed', 'tracks': []}]})
        self.assertEqual(data['albums'], [])

    def test_delete_album_rolls_back_when_save_fails(self):
        library = self.server.library
        library.bootstrap([{'title': 'A', 'tracks': []}])
        album = library.albums[0]
        folder = library.folder(album)
        def fail():
            raise OSError('simulated write failure')
        library.save = fail
        with self.assertRaises(OSError):
            library.delete_album(album['id'])
        self.assertTrue(folder.is_dir())
        self.assertEqual(library.album(album['id']), album)

    def test_failed_move_rolls_back_files_and_metadata(self):
        library = self.server.library
        library.bootstrap([{'title': 'Source', 'artist': 'Artist', 'genre': 'Test', 'tracks': []}])
        source = library.albums[0]
        target = library.create({'title': 'Target'})
        library.upload(source['id'], 'song.wav', io.BytesIO(b'RIFFdata'), 8)
        track = source['tracks'][0]
        path = library.media(track['id'])
        real_save = library.save
        calls = 0
        def fail_once():
            nonlocal calls
            calls += 1
            if calls == 1:
                raise OSError('simulated disk failure')
            real_save()
        library.save = fail_once
        with self.assertRaises(OSError):
            library.move([track['id']], target['id'])
        self.assertTrue(path.exists())
        self.assertEqual(library.album(source['id'])['tracks'][0]['id'], track['id'])
        self.assertEqual(library.album(target['id'])['tracks'], [])


if __name__ == '__main__':
    unittest.main()
