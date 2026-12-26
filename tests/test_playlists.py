import importlib.util
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import downloads
from server import Library


class PlaylistTests(unittest.TestCase):
    def test_links(self):
        for url in ['https://youtube.com/playlist?list=PLdemo', 'https://youtu.be/0123456789A?list=PLdemo',
                    'https://music.youtube.com/watch?v=0123456789A&list=PLdemo']:
            self.assertEqual(downloads.playlist_id(url), 'PLdemo')
        for url in ['https://youtube.com.evil/playlist?list=PLdemo', 'https://youtube.com/playlist?list=../x',
                    'file:///playlist?list=PLdemo']:
            with self.assertRaises(ValueError):
                downloads.playlist_id(url)

    @unittest.skipUnless(importlib.util.find_spec('yt_dlp'), 'requires yt-dlp')
    def test_flat_preview(self):
        with patch('yt_dlp.YoutubeDL') as ydl:
            fake = ydl.return_value.__enter__.return_value
            fake.extract_info.return_value = dict(title='Demo', entries=[
                dict(id='0123456789A', title='One'), dict(id='0123456789A'), None,
                dict(id='0123456789B', title='[Private video]'), dict(id='0123456789C', live_status='is_live')])
            result = downloads.playlist_preview('PLdemo')
            self.assertEqual([x['reason'] for x in result['entries']],
                             ['', 'Повтор', 'Недоступно', 'Недоступно', 'Недоступно'])
            fake.extract_info.assert_called_once_with('https://www.youtube.com/playlist?list=PLdemo', download=False)

    @unittest.skipUnless(importlib.util.find_spec('yt_dlp'), 'requires yt-dlp')
    def test_resume_retry_order_duplicates(self):
        with tempfile.TemporaryDirectory() as tmp, patch('downloads.shutil.which', return_value='ffmpeg'):
            root = Path(tmp)
            library = Library(root)
            library.bootstrap([])
            def queue():
                return downloads.Downloads(root / 'downloads', library.register_download,
                                           library.has_download, library.create_playlist_album, library.download_keys)
            service = queue()
            service.request('pause', {'paused': True})
            data = dict(url='https://youtube.com/playlist?list=PLdemo', newAlbum={'title':'List'},
                        entries=[dict(id='0123456789'+c, title=c) for c in 'ABBC'])
            code, result = service.request('batch', data)
            self.assertEqual((code,result['count'],result['skipped']), (202,3,1))
            self.assertEqual(service.request('batch', data)[0],409)
            album = library.albums[0]
            self.assertEqual(len(library.albums),1)
            service = queue()
            self.assertTrue(service.paused)
            jobs = list(service.jobs.values())
            service.request('cancel', {'id': jobs[0]['id']})
            first_try = True
            def convert(job):
                nonlocal first_try
                if job['title'] == 'B' and first_try:
                    first_try = False
                    return dict(state='error', error='unavailable')
                output = root / 'sample.m4a'
                output.write_bytes(b'audio')
                track, album_id = library.register_download(output, dict(title=job['title'],videoId=job['videoId'],
                    playlistId=job['playlistId'],importBatch=job['batch'],position=job['position']), job['albumId'])
                return dict(state='done', file=track['filename'], albumId=album_id)
            def wait():
                for _ in range(300):
                    if not service.running:
                        return
                    time.sleep(.01)
                self.fail('Worker did not finish')
            with patch.object(service, 'run', side_effect=convert):
                service.request('pause', {'paused':False})
                wait()
                self.assertEqual([j['state'] for j in jobs],['cancelled','error','done'])
                for job in reversed(jobs[:2]):
                    service.request('retry', {'id':job['id']})
                    wait()
            self.assertEqual([t['title'] for t in Library(root).album(album['id'])['tracks']],list('ABC'))
            self.assertEqual(service.request('clear', {})[1]['jobs'],[])
            self.assertEqual(queue().request('batch',data)[0],409)
