"""Local player server. Run with Python 3.10+: python server.py."""
import argparse
import errno
import base64
import copy
import json
import mimetypes
import subprocess
import time
from http.client import HTTPConnection, HTTPException
import os
import re
import shutil
import threading
import uuid
import webbrowser
from downloads import Downloads, available_path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit

ROOT = Path(__file__).resolve().parent
LOCK = threading.RLock()
MAX_UPLOAD = 512 * 1024 * 1024
MAX_COVER = 640 * 1024
AUDIO_EXTENSIONS = {'.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus', '.webm'}
DIST = ROOT / 'dist'


def ui_assets():
    return {'/', '/index.html'} | {
        '/' + asset.relative_to(DIST).as_posix()
        for asset in (DIST / 'assets').glob('*') if asset.is_file()
    }


DEMO_ALBUMS = {
    ('CYBER VOID // VOL. 1', 'Void Synthesizer'),
    ('NEURAL HORIZON', 'Quantum Drone'),
    ('OBSIDIAN REACTOR', 'Aether Engine'),
}


class Library:
    def __init__(self, root):
        self.root = Path(root)
        self.path = self.root / 'library.json'
        state = json.loads(self.path.read_text(encoding='utf-8')) if self.path.exists() else {}
        self.albums = state.get('albums', [])
        self.tags = state.get('tags', [])
        self.loose = {'id': 'loose', 'tracks': state.get('unassigned', []), 'artist': '', 'genre': ''}

    def collections(self):
        return [self.loose, *self.albums]

    def collection(self, album_id):
        return self.loose if album_id == 'loose' else self.album(album_id)

    def track_dir(self, collection):
        if collection is self.loose:
            folder = self.root / 'downloads'
            if folder.resolve().parent != self.root.resolve():
                raise ValueError('Invalid download folder')
            return folder
        return self.folder(collection) / 'tracks'

    def has_download(self, key, fmt):
        with LOCK:
            return any(t.get('videoId') == key and t['format'] == fmt.upper()
                       for group in self.collections() for t in group['tracks'])

    def download_keys(self):
        with LOCK:
            return {(t['videoId'], t['format'].lower()) for group in self.collections()
                    for t in group['tracks'] if t.get('videoId')}

    def create_playlist_album(self, data):
        if not isinstance(data, dict):
            raise ValueError('Укажите параметры альбома.')
        with LOCK:
            return self.create({k: data[k] for k in ('title', 'artist', 'cover') if k in data})['id']

    def add_download(self, path, metadata, collection):
        track_id = 'track_' + uuid.uuid4().hex
        track = dict(metadata, id=track_id, type='file', genre=collection.get('genre', ''), format=path.suffix[1:].upper(),
                     filename=path.name, originalName=path.name, url='/media/' + track_id)
        tracks = collection['tracks']
        if 'importBatch' in track:
            # Retrying a failed item must not push it after its successors.
            index = next((i for i, t in enumerate(tracks) if t.get('importBatch') == track['importBatch']
                          and t['position'] > track['position']), len(tracks))
            tracks.insert(index, track)
        else:
            tracks.insert(0, track)
        return track

    def register_download(self, output, metadata, album_id='loose'):
        with LOCK:
            # The album may have been deleted while the worker was running.
            collection = self.collection(album_id) or self.loose
            folder = self.track_dir(collection)
            folder.mkdir(parents=True, exist_ok=True)
            target = available_path(folder, metadata['title'], output.suffix[1:])
            output.rename(target)
            track = self.add_download(target, metadata, collection)
            try:
                self.save_album_metadata(collection)
                self.save_index()
            except Exception:
                collection['tracks'].remove(track)
                target.rename(output)
                self.save_album_metadata(collection)
                raise
            return track, collection['id']

    def index_downloads(self):
        # Earlier releases stored downloads as <videoId>.<format> without metadata.
        folder = self.track_dir(self.loose)
        known = {t.get('filename') for t in self.loose['tracks']}
        previous = len(self.loose['tracks'])
        for path in folder.glob('*'):
            if path.name in known or path.is_symlink() or not path.is_file() or path.suffix.lower() not in AUDIO_EXTENSIONS:
                continue
            metadata = dict(title=path.stem, artist='', duration=0)
            if re.fullmatch(r'[A-Za-z0-9_-]{11}', path.stem):
                metadata['videoId'] = path.stem
            self.add_download(path, metadata, self.loose)
        if previous != len(self.loose['tracks']):
            self.save_index()

    def state(self):
        return {'albums': self.albums, 'tags': self.tags, 'unassigned': self.loose['tracks']}

    def album(self, album_id):
        return next((a for a in self.albums if a['id'] == album_id), None)

    def folder(self, album):
        path = (self.root / 'albums' / album['folder']).resolve()
        if path == (self.root / 'albums').resolve() or not path.is_relative_to((self.root / 'albums').resolve()):
            raise ValueError('Invalid album folder')
        return path

    def prepare(self, album):
        album = copy.deepcopy(album)
        album['id'] = 'album_' + uuid.uuid4().hex
        slug = re.sub(r'[^\w-]+', '-', str(album.get('title', 'album')), flags=re.UNICODE).strip('-')[:50] or 'album'
        album['folder'] = album['id'] + '-' + slug
        album['tracks'] = album.get('tracks', [])
        return album

    def save(self):
        self.root.mkdir(parents=True, exist_ok=True)
        for album in self.albums:
            self.save_album_metadata(album)
        self.save_index()

    def save_album_metadata(self, album):
        if album is self.loose:
            return
        folder = self.folder(album)
        (folder / 'tracks').mkdir(parents=True, exist_ok=True)
        self.atomic_json(folder / 'album.json', album)

    def save_index(self):
        self.root.mkdir(parents=True, exist_ok=True)
        self.atomic_json(self.path, {'version': 1, **self.state()})

    @staticmethod
    def atomic_json(path, data):
        temp = path.with_suffix('.tmp')
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        os.replace(temp, path)

    def bootstrap(self, albums):
        if not self.path.exists():
            self.albums = [self.prepare(a) for a in albums]
            self.save()
        self.index_downloads()
        changed = False
        for album in list(self.albums):
            tracks = [t for t in album['tracks'] if not (
                t.get('type') == 'procedural' and re.fullmatch(r'synth_[1-7]', t.get('id', '')))]
            if not tracks and (album.get('title'), album.get('artist')) in DEMO_ALBUMS:
                self.delete_album(album['id'])
            elif tracks != album['tracks']:
                album['tracks'] = tracks
                changed = True
        if changed:
            self.save()

    def create(self, data):
        album = self.prepare({
            **self.album_fields(data),
            'genre': str(data.get('genre') or 'Electronic')[:200],
            'theme': data.get('theme', 'onyx'), 'year': str(__import__('datetime').date.today().year),
            'tracks': [],
        })
        self.albums.append(album)
        try:
            self.write_album(album, data, creating=True)
        except Exception:
            self.albums.remove(album)
            raise
        return album

    @staticmethod
    def album_fields(data):
        title = str(data.get('title') or '').strip()
        if not title or len(title) > 200:
            raise ValueError('Укажите название альбома (до 200 символов)')
        fields = {'title': title, 'artist': str(data.get('artist') or '').strip()[:200]}
        if 'tags' in data:
            tags = data['tags']
            if not isinstance(tags, list) or any(not isinstance(t, str) or len(t) > 48 for t in tags):
                raise ValueError('Теги должны быть не длиннее 48 символов')
            fields['tags'] = list(dict.fromkeys(t.strip() for t in tags if t.strip()))
        if 'description' in data:
            fields['description'] = str(data['description'] or '').strip()[:500]
        return fields

    def edit_album(self, data):
        album = self.album(data['albumId'])
        if not album:
            raise ValueError('Альбом не найден')
        self.write_album(album, data)

    def cover_path(self, album):
        filename = album.get('coverFile') or ''
        if re.fullmatch(r'cover-[0-9a-f]{32}\.jpg', filename):
            folder = self.folder(album)
            path = (folder / filename).resolve()
            if path.parent == folder:
                return path
        return None

    def write_album(self, album, data, creating=False):
        fields = self.album_fields(data)
        source = data.get('cover')
        image = None
        if source is not None:
            prefix = 'data:image/jpeg;base64,'
            if not isinstance(source, str) or not source.startswith(prefix):
                raise ValueError('Не удалось прочитать обложку')
            image = base64.b64decode(source[len(prefix):], validate=True)
            if not image.startswith(b'\xff\xd8\xff') or not image.endswith(b'\xff\xd9') or len(image) > MAX_COVER:
                raise ValueError('Не удалось прочитать обложку')
        previous = album.copy()
        old_cover = self.cover_path(album)
        new_cover = None
        metadata_written = False
        try:
            if 'cover' in data:
                if image is not None:
                    filename = 'cover-' + uuid.uuid4().hex + '.jpg'
                    new_cover = self.folder(album) / filename
                    new_cover.parent.mkdir(parents=True, exist_ok=True)
                    new_cover.write_bytes(image)
                    fields.update(coverFile=filename, coverUrl=f'/covers/{album["id"]}?v={filename}')
                else:
                    album.pop('coverFile', None)
                    album.pop('coverUrl', None)
            album.update(fields)
            self.save_album_metadata(album)
            metadata_written = True
            self.save_index()
        except Exception:
            album.clear()
            album.update(previous)
            if new_cover:
                new_cover.unlink(missing_ok=True)
            if metadata_written:
                if creating:
                    (self.folder(album) / 'album.json').unlink(missing_ok=True)
                else:
                    self.save_album_metadata(album)
            raise
        if 'cover' in data and old_cover:
            try:
                old_cover.unlink(missing_ok=True)
            except OSError:
                pass

    @staticmethod
    def tag_name(name):
        if not isinstance(name, str):
            raise ValueError('Введите название тега')
        name = ' '.join(name.split())
        if not 0 < len(name) <= 48:
            raise ValueError('Введите название тега (до 48 символов)')
        return name

    def add_tag(self, name):
        name = self.tag_name(name)
        existing = next((tag for tag in self.tags if tag.lower() == name.lower()), None)
        if existing:
            return existing
        self.tags.append(name)
        try:
            self.save_index()
        except OSError:
            self.tags.pop()
            raise
        return name

    def rename_tag(self, old, name):
        name = self.tag_name(name)
        known = set(self.tags)
        for album in self.collections():
            known.update(album.get('tags', []))
        if not isinstance(old, str) or old not in known:
            raise ValueError('Тег не найден')
        if name == old:
            return name
        if any(tag != old and tag.lower() == name.lower() for tag in known):
            raise ValueError('Тег с таким названием уже есть')

        previous = self.tags
        self.tags = [name if tag == old else tag for tag in previous]
        if old not in previous:
            self.tags.append(name)
        changes, written = [], []
        try:
            for album in self.collections():
                affected = False
                for item in [album, *album['tracks']]:
                    if old in item.get('tags', []):
                        changes.append((item, item['tags']))
                        item['tags'] = [name if tag == old else tag for tag in item['tags']]
                        affected = True
                if affected:
                    self.save_album_metadata(album)
                    written.append(album)
            self.save_index()
        except OSError:
            self.tags = previous
            for item, tags in changes:
                item['tags'] = tags
            for album in written:
                self.save_album_metadata(album)
            raise
        return name

    def set_track_tags(self, track_id, tags):
        if not isinstance(tags, list) or any(not isinstance(tag, str) or tag not in self.tags for tag in tags):
            raise ValueError('Выберите теги из списка')
        for album in self.collections():
            for track in album['tracks']:
                if track['id'] == track_id:
                    previous = track.get('tags')
                    track['tags'] = list(dict.fromkeys(tags))
                    metadata_written = False
                    try:
                        self.save_album_metadata(album)
                        metadata_written = True
                        self.save_index()
                    except OSError:
                        if previous is None:
                            track.pop('tags')
                        else:
                            track['tags'] = previous
                        if metadata_written:
                            self.save_album_metadata(album)
                        raise
                    return
        raise ValueError('Трек не найден')

    def upload(self, album_id, name, stream, length):
        album = self.collection(album_id)
        if not album:
            raise ValueError('Альбом не найден')
        name = Path(name.replace('\\', '/')).name
        ext = Path(name).suffix.lower()
        if ext not in AUDIO_EXTENSIONS:
            raise ValueError('Неподдерживаемый аудиофайл')
        if not 0 < length <= MAX_UPLOAD:
            raise ValueError('Размер файла должен быть от 1 байта до 512 МБ')
        track_id = 'track_' + uuid.uuid4().hex
        filename = track_id + ext
        self.track_dir(album).mkdir(parents=True, exist_ok=True)
        dest = self.track_dir(album) / filename
        title = Path(name).stem
        artist = album['artist']
        if ' - ' in title:
            artist, title = title.split(' - ', 1)
        track = {'id': track_id, 'title': title, 'artist': artist, 'type': 'file',
                 'genre': album['genre'], 'format': ext[1:].upper(), 'duration': 0,
                 'filename': filename, 'originalName': name, 'url': '/media/' + track_id}
        try:
            with dest.open('xb') as output:
                remaining = length
                while remaining:
                    chunk = stream.read(min(1024 * 1024, remaining))
                    if not chunk:
                        raise ValueError('Загрузка прервана')
                    output.write(chunk)
                    remaining -= len(chunk)
            album['tracks'].append(track)
            self.save()
        except Exception:
            if track in album['tracks']:
                album['tracks'].remove(track)
            dest.unlink(missing_ok=True)
            raise

    def change_track(self, action, data):
        track_id = data['trackId']
        pair = next(((a, t) for a in self.collections() for t in a['tracks'] if t['id'] == track_id), None)
        if not pair:
            raise ValueError('Трек не найден')
        album, track = pair
        snapshot = copy.deepcopy((self.albums, self.loose))
        source = self.media(track_id)
        archived = copied = None
        modified = None
        try:
            if action == 'edit':
                title = str(data.get('title') or '').strip()
                if not title or len(title) > 200:
                    raise ValueError('Укажите название трека (до 200 символов)')
                track.update(title=title, artist=str(data.get('artist') or '').strip()[:200])
            elif action == 'delete':
                archive = (self.root / '.trash' / uuid.uuid4().hex).resolve()
                if not archive.is_relative_to(self.root.resolve()):
                    raise ValueError('Invalid archive folder')
                archive.mkdir(parents=True)
                self.atomic_json(archive / 'track.json', dict(track, albumId=album['id']))
                if source and source.exists():
                    archived = source.rename(archive / source.name)
                album['tracks'].remove(track)
            elif action == 'copy':
                target = self.collection(data['targetAlbumId'])
                if not target:
                    raise ValueError('Альбом не найден')
                clone = copy.deepcopy(track)
                clone['id'] = 'track_' + uuid.uuid4().hex
                if source:
                    clone['filename'] = clone['id'] + source.suffix
                    clone['url'] = '/media/' + clone['id']
                    self.track_dir(target).mkdir(parents=True, exist_ok=True)
                    dest = self.track_dir(target) / clone['filename']
                    with source.open('rb') as src, dest.open('xb') as out:
                        copied = dest
                        shutil.copyfileobj(src, out)
                target['tracks'].append(clone)
            else:
                raise ValueError('Неизвестное действие')
            modified = target if action == 'copy' else album
            self.save_album_metadata(modified)
            self.save_index()
        except Exception:
            self.albums, self.loose = snapshot
            if archived:
                archived.rename(source)
            if copied:
                copied.unlink(missing_ok=True)
            if modified:
                self.save_album_metadata(self.collection(modified['id']))
            raise

    def move(self, track_ids, target_id):
        target = self.collection(target_id)
        if not target or not isinstance(track_ids, list) or not track_ids:
            raise ValueError('Выберите треки и целевой альбом')
        wanted = set(track_ids)
        found = [(album, track) for album in self.collections() for track in album['tracks'] if track['id'] in wanted]
        if len(found) != len(wanted):
            raise ValueError('Один из треков не найден. Обновите медиатеку')
        snapshot = copy.deepcopy((self.albums, self.loose))
        moved = []
        try:
            for album, track in found:
                if album is target:
                    continue
                if track.get('filename'):
                    source = self.media(track['id'])
                    folder = self.track_dir(target)
                    folder.mkdir(parents=True, exist_ok=True)
                    dest = available_path(folder, source.stem, source.suffix[1:])
                    track['filename'] = dest.name
                    source.rename(dest)
                    moved.append((source, dest))
                album['tracks'].remove(track)
                target['tracks'].append(track)
            self.save()
        except Exception:
            for source, dest in reversed(moved):
                dest.rename(source)
            self.albums, self.loose = snapshot
            self.save()
            raise

    def media(self, track_id):
        for album in self.collections():
            for track in album['tracks']:
                if track['id'] == track_id and track.get('filename'):
                    path = (self.track_dir(album) / track['filename']).resolve()
                    if path.parent != self.track_dir(album).resolve():
                        raise ValueError('Invalid track path')
                    return path
        return None

    def delete_album(self, album_id):
        album = self.album(album_id)
        if not album:
            raise ValueError('Альбом не найден')
        source = self.folder(album)
        # Removal from the library is reversible; preserve the album and audio.
        archive_root = (self.root / '.trash').resolve()
        if not archive_root.is_relative_to(self.root.resolve()):
            raise ValueError('Invalid archive folder')
        archive_root.mkdir(parents=True, exist_ok=True)
        archive = (archive_root / (album['folder'] + '-' + uuid.uuid4().hex)).resolve()
        if archive.parent != archive_root:
            raise ValueError('Invalid archive path')
        position = self.albums.index(album)
        source.rename(archive)
        self.albums.pop(position)
        try:
            self.save()
        except Exception:
            archive.rename(source)
            self.albums.insert(position, album)
            raise


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST), **kwargs)

    def end_headers(self):
        if getattr(self, 'path', '').partition('?')[0] in self.server.ui_assets:
            self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def json_response(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == '/api/instance':
            return self.json_response(200, {'instance': self.server.instance})
        if path == '/api/library':
            with LOCK:
                library = self.server.library
                return self.json_response(200, library.state())
        if path.startswith('/covers/'):
            with LOCK:
                library = self.server.library
                album = library.album(unquote(path[len('/covers/'):]))
                cover = library.cover_path(album) if album else None
                if not cover or not cover.is_file():
                    return self.send_error(404)
                data = cover.read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'image/jpeg')
            self.send_header('X-Content-Type-Options', 'nosniff')
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        if path.startswith('/media/'):
            with LOCK:
                media = self.server.library.media(unquote(path[7:]))
                if not media or not media.is_file():
                    return self.send_error(404)
                # Open before releasing the lock so moves cannot interrupt lookup.
                content = media.open('rb')
            with content:
                size = os.fstat(content.fileno()).st_size
                start, end = 0, size - 1
                range_header = self.headers.get('Range')
                if range_header:
                    match = re.fullmatch(r'bytes=(\d*)-(\d*)', range_header)
                    if not match or not any(match.groups()):
                        return self.send_error(416)
                    left, right = match.groups()
                    if left:
                        start = int(left)
                        end = min(int(right), end) if right else end
                    else:
                        start = max(0, size - int(right))
                    if start > end or start >= size:
                        self.send_response(416)
                        self.send_header('Content-Range', f'bytes */{size}')
                        self.end_headers()
                        return
                self.send_response(206 if range_header else 200)
                self.send_header('Content-Type', mimetypes.guess_type(media.name)[0] or 'application/octet-stream')
                self.send_header('Accept-Ranges', 'bytes')
                self.send_header('Content-Length', str(end - start + 1))
                if range_header:
                    self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
                self.end_headers()
                content.seek(start)
                remaining = end - start + 1
                try:
                    while remaining:
                        chunk = content.read(min(65536, remaining))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        remaining -= len(chunk)
                except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                    pass
            return
        if path not in self.server.ui_assets:
            return self.send_error(404)
        if path == '/':
            self.path = '/index.html'
        super().do_GET()

    def do_POST(self):
        # Mutations are only available to the app served by this local server.
        host = self.headers.get('Host', '')
        if host not in {f'127.0.0.1:{self.server.server_port}', f'localhost:{self.server.server_port}'}:
            return self.json_response(403, {'error': 'Invalid host'})
        if self.headers.get('Origin') not in {None, 'http://' + host} or self.headers.get('X-Player-Request') != '1':
            return self.json_response(403, {'error': 'Invalid request origin'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            route = urlsplit(self.path)
            if route.path.startswith('/api/downloads/'):
                limit = 8 * 1024 * 1024 if route.path == '/api/downloads/batch' else 8192
                if not 0 < length <= limit:
                    raise ValueError('Invalid request size')
                data = json.loads(self.rfile.read(length))
                if route.path in ('/api/downloads/start', '/api/downloads/batch') and isinstance(data, dict):
                    with LOCK:
                        if not self.server.library.collection(data.get('albumId', 'loose')):
                            raise ValueError('Альбом не найден. Обновите список альбомов.')
                return self.json_response(*self.server.downloads.request(
                    route.path[len('/api/downloads/'):], data))
            with LOCK:
                library = self.server.library
                if route.path.startswith('/api/upload/'):
                    album_id = unquote(route.path[len('/api/upload/'):])
                    name = parse_qs(route.query).get('name', ['audio.mp3'])[0]
                    library.upload(album_id, name, self.rfile, length)
                    extra = {}
                else:
                    if not 0 < length <= 1024 * 1024:
                        raise ValueError('Invalid request size')
                    data = json.loads(self.rfile.read(length))
                    extra = {}
                    if route.path == '/api/bootstrap':
                        library.bootstrap(data['albums'])
                    elif route.path == '/api/albums':
                        extra['albumId'] = library.create(data)['id']
                    elif route.path == '/api/albums/edit':
                        library.edit_album(data)
                    elif route.path == '/api/tags':
                        extra['tag'] = library.add_tag(data['name'])
                    elif route.path == '/api/tags/rename':
                        extra['tag'] = library.rename_tag(data['old'], data['name'])
                    elif route.path == '/api/tracks/tags':
                        library.set_track_tags(data['trackId'], data['tags'])
                    elif route.path in ('/api/tracks/edit', '/api/tracks/delete', '/api/tracks/copy'):
                        library.change_track(route.path.split('/')[-1], data)
                    elif route.path == '/api/move':
                        library.move(data['trackIds'], data['targetAlbumId'])
                    elif route.path == '/api/albums/delete':
                        library.delete_album(data['albumId'])
                    else:
                        return self.json_response(404, {'error': 'Unknown endpoint'})
                self.json_response(200, {**library.state(), **extra})
        except (ValueError, KeyError, TypeError) as error:
            self.json_response(400, {'error': str(error)})
        except OSError:
            self.json_response(409, {'error': 'Не удалось сохранить файлы. Проверьте доступ к папке и закройте файл в других программах.'})


class PlayerServer(ThreadingHTTPServer):
    # On Windows SO_REUSEADDR can put two listeners on the same port.
    allow_reuse_address = os.name != 'nt'
    allow_reuse_port = False


def make_server(port=8765, library_root=None, *, fallback=False):
    if not 0 <= port <= 65535:
        raise ValueError('Port must be between 0 and 65535')
    candidates = [port]
    if fallback and port:
        candidates.extend(range(port + 1, min(65536, port + 20)))
        candidates.append(0)  # Let the OS choose and bind a free port atomically.
    for candidate in candidates:
        try:
            server = PlayerServer(('127.0.0.1', candidate), Handler)
            break
        except OSError as error:
            unavailable = error.errno == errno.EADDRINUSE or getattr(error, 'winerror', None) == 10013
            if not fallback or not candidate or not unavailable:
                raise
    else:
        raise OSError('No available player port')
    server.ui_assets = ui_assets()
    server.instance = uuid.uuid4().hex
    server.library = Library(library_root or ROOT / 'library')
    server.downloads = Downloads(server.library.track_dir(server.library.loose),
                                 server.library.register_download, server.library.has_download,
                                 server.library.create_playlist_album, server.library.download_keys)
    return server


def try_lock(handle):
    # The OS releases this lock even when the console is closed abruptly.
    handle.seek(0)
    try:
        if os.name == 'nt':
            import msvcrt
            msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError as error:
        if error.errno in (errno.EACCES, errno.EAGAIN):
            return False
        raise
    return True


def running_port(marker):
    try:
        info = json.loads(marker.read_text(encoding='utf-8'))
        port = info['port']
        if not isinstance(port, int) or not 1 <= port <= 65535:
            return None
        connection = HTTPConnection('127.0.0.1', port, timeout=1)
        try:
            connection.request('GET', '/api/instance')
            response = connection.getresponse()
            if response.status == 200 and json.loads(response.read(256))['instance'] == info['instance']:
                return port
        finally:
            connection.close()
    except (OSError, HTTPException, ValueError, TypeError, KeyError):
        pass
    return None


def build_player():
    npm = shutil.which('npm.cmd' if os.name == 'nt' else 'npm')
    if not npm:
        raise SystemExit('Install Node.js and npm first.')
    vite = 'vite.cmd' if os.name == 'nt' else 'vite'
    if not (ROOT / 'node_modules' / '.bin' / vite).exists():
        subprocess.run([npm, 'ci', '--no-audit', '--no-fund'], cwd=ROOT, check=True)
    subprocess.run([npm, 'run', 'build'], cwd=ROOT, check=True)


def show_player(port, launch_browser):
    url = f'http://127.0.0.1:{port}'
    print(f'Lado: {url}', flush=True)
    if launch_browser:
        webbrowser.open(f'{url}/?v={time.time_ns()}')


def launch(args):
    root = ROOT / 'library'
    root.mkdir(exist_ok=True)
    marker = root / '.lado.json'
    with (root / '.lado.lock').open('a+b') as handle:
        deadline = time.monotonic() + 120
        while not try_lock(handle):
            port = running_port(marker)
            if port:
                print('Lado is already running.')
                show_player(port, args.open)
                return
            if time.monotonic() >= deadline:
                raise SystemExit('Lado is starting or unresponsive. Check the original console.')
            time.sleep(.3)
        marker.unlink(missing_ok=True)
        if args.build:
            build_player()
        if args.open and not (DIST / 'index.html').is_file():
            raise SystemExit('Run npm run build first.')
        with make_server(args.port, root, fallback=args.auto_port) as server:
            Library.atomic_json(marker, dict(port=server.server_port, instance=server.instance))
            try:
                show_player(server.server_port, args.open)
                print(f'Library: {root}\nCtrl+C to stop', flush=True)
                server.serve_forever()
            finally:
                marker.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--open', action='store_true')
    parser.add_argument('--build', action='store_true')
    parser.add_argument('--auto-port', action=argparse.BooleanOptionalAction, default=True)
    try:
        launch(parser.parse_args())
    except KeyboardInterrupt:
        pass
