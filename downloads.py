"""YouTube previews and durable, sequential audio imports."""
import json
import os
import re
import shutil
import sys
import tempfile
import threading
import uuid
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

FORMATS = ('mp3', 'm4a')
LIMIT = 512 * 1024 * 1024


def available_path(folder, title, fmt):
    # Keep the full display title in tags; only the filename needs Windows rules.
    stem = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '_', title).strip().rstrip('. ')
    stem = stem.encode('utf-16-le')[:200].decode('utf-16-le', 'ignore').rstrip('. ') or 'Audio'
    if re.fullmatch(r'CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]', stem.split('.')[0].strip(), re.I):
        stem = '_' + stem
    target = folder / f'{stem}.{fmt}'
    index = 2
    while target.exists():
        target = folder / f'{stem} ({index}).{fmt}'
        index += 1
    return target


def tag_audio(path, title, artist):
    from mutagen import File
    audio = File(path, easy=True)
    if audio.tags is None:
        audio.add_tags()
    audio['title'] = [title]
    if artist:
        audio['artist'] = [artist]
    audio.save()


def video_id(url):
    if not isinstance(url, str) or len(url) > 2048:
        raise ValueError('Invalid URL')
    parsed = urlsplit(url.strip())
    key = ''
    if parsed.scheme in ('http', 'https'):
        if parsed.netloc.lower() == 'youtu.be':
            key = parsed.path[1:]
        elif parsed.netloc.lower() in ('youtube.com', 'www.youtube.com', 'music.youtube.com', 'm.youtube.com'):
            if parsed.path == '/watch':
                key = parse_qs(parsed.query).get('v', [''])[0]
            elif parsed.path.startswith(('/shorts/', '/embed/', '/live/')):
                key = parsed.path.split('/', 2)[2]
    if not re.fullmatch(r'[A-Za-z0-9_-]{11}', key):
        raise ValueError('Укажите ссылку на одно видео YouTube.')
    return key


def watch(key):
    return 'https://www.youtube.com/watch?v=' + key


def options():
    opts = dict(quiet=True, noprogress=True, no_warnings=True, noplaylist=True, socket_timeout=12,
                retries=2, extractor_retries=1, js_runtimes={'node': {}},
                cachedir=False, allowed_extractors=['youtube'])
    folder = Path(sys.executable).parent
    if (folder / 'ffmpeg.exe').is_file():
        opts['ffmpeg_location'] = str(folder)
    return opts


def preview(key):
    from yt_dlp import YoutubeDL
    with YoutubeDL(options()) as ydl:
        info = ydl.extract_info(watch(key), download=False)
    return dict(id=key, url=watch(key), title=info.get('title'), channel=info.get('channel'),
                thumbnail=info.get('thumbnail'), duration=info.get('duration'),
                embedUrl=None if info.get('playable_in_embed') is False else
                'https://www.youtube-nocookie.com/embed/' + key)



ACTIVE = ('queued', 'loading', 'converting')
MAX_ENTRIES = 5000


def playlist_id(url):
    if not isinstance(url, str) or len(url) > 2048:
        raise ValueError('Некорректная ссылка')
    link = urlsplit(url.strip())
    host = link.netloc.lower()
    valid = host in ('youtube.com', 'www.youtube.com', 'music.youtube.com', 'm.youtube.com', 'youtu.be')
    key = parse_qs(link.query).get('list', [''])[0]
    if not valid or link.scheme not in ('http', 'https') or not re.fullmatch(r'[A-Za-z0-9_-]{2,128}', key):
        raise ValueError('Укажите ссылку на плейлист YouTube.')
    return key


def playlist_preview(key):
    from yt_dlp import YoutubeDL
    url = 'https://www.youtube.com/playlist?list=' + key
    opts = dict(options(), noplaylist=False, extract_flat='in_playlist', playlistend=MAX_ENTRIES + 1,
                allowed_extractors=['youtube:tab', 'youtube:playlist', 'youtube'])
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(url, download=False)
        entries = list(info.get('entries') or [])
    if not entries:
        raise ValueError('Плейлист пуст или недоступен.')
    if len(entries) > MAX_ENTRIES:
        raise ValueError('В плейлисте больше 5000 видео.')
    items = []
    seen = set()
    for pos, entry in enumerate(entries, 1):
        entry = entry or {}
        vid = entry.get('id') or ''
        title = entry.get('title') or ''
        blocked = (not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid)
                   or entry.get('availability') in ('private', 'premium_only', 'subscriber_only', 'needs_auth')
                   or entry.get('live_status') in ('is_live', 'is_upcoming')
                   or title.lower() in ('[private video]', '[deleted video]', '[unavailable video]'))
        reason = 'Недоступно' if blocked else 'Повтор' if vid in seen else ''
        if not blocked:
            seen.add(vid)
        items.append(dict(id=vid if not blocked else '', index=pos, title=title or vid or 'Видео недоступно',
                          reason=reason, channel=entry.get('channel') or entry.get('uploader') or '',
                          duration=entry.get('duration')))
    covers = [t['url'] for t in info.get('thumbnails') or [] if t.get('url', '').startswith('https://i.ytimg.com/')]
    first = next((i['id'] for i in items if i['id']), '')
    return dict(id=key, url=url, title=info.get('title') or 'Плейлист', channel=info.get('channel') or '',
                thumbnail=covers[-1] if covers else f'https://i.ytimg.com/vi/{first}/hqdefault.jpg' if first else '',
                entries=items)


class Downloads:
    def __init__(self, root, register=None, exists=None, create_album=None, known=None):
        self.root = root
        self.register = register
        self.exists = exists
        self.create_album = create_album
        self.known = known
        self.lock = threading.Lock()
        self.previews = threading.BoundedSemaphore(2)
        self.path = root / 'queue.json'
        self.jobs = {}
        self.paused = False
        self.running = False
        if self.path.is_file():
            state = json.loads(self.path.read_text(encoding='utf-8'))
            self.paused = state['paused']
            for job in state['jobs']:
                if job['state'] in ACTIVE:
                    job.update(state='queued', downloaded=0)
                self.jobs[job['id']] = job
            with self.lock:
                self._wake()

    def _save(self):
        self.root.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix('.tmp')
        tmp.write_text(json.dumps(dict(paused=self.paused, jobs=list(self.jobs.values())),
                                  ensure_ascii=False), encoding='utf-8')
        os.replace(tmp, self.path)

    def _wake(self):
        if not self.running and not self.paused and any(j['state'] == 'queued' for j in self.jobs.values()):
            self.running = True
            threading.Thread(target=self._worker, daemon=True).start()

    def _worker(self):
        while True:
            with self.lock:
                job = next((j for j in self.jobs.values() if j['state'] == 'queued'), None)
                if self.paused or not job:
                    self.running = False
                    return
                job['state'] = 'loading'
            # A crash can happen between committing the file and checkpointing the queue.
            try:
                if self.exists and self.exists(job['videoId'], job['format']):
                    result = dict(state='skipped')
                else:
                    result = self.run(job)
            except Exception:
                result = dict(state='error', error='Не удалось обработать трек.')
            with self.lock:
                job.update(result)
                try:
                    self._save()
                except OSError:
                    self.running = False
                    self.paused = True
                    return

    def _snapshot(self):
        return dict(paused=self.paused, jobs=[job.copy() for job in self.jobs.values()])

    def _control(self, action, data):
        with self.lock:
            if action == 'queue':
                return 200, self._snapshot()
            if action == 'status':
                job = self.jobs.get(data.get('id'))
                return (200, job.copy()) if job else (404, {'error': 'Unknown job'})
            if action == 'pause':
                if not isinstance(data.get('paused'), bool):
                    raise ValueError('Укажите состояние очереди.')
                self.paused = data['paused']
            elif action == 'clear':
                self.jobs = {k: j for k, j in self.jobs.items() if j['state'] in ACTIVE}
            else:
                job = self.jobs.get(data.get('id'))
                if not job:
                    return 404, {'error': 'Задача не найдена.'}
                if action == 'cancel' and job['state'] == 'queued':
                    job.update(state='cancelled')
                elif action == 'retry' and job['state'] in ('error', 'cancelled'):
                    if any(j['state'] in ACTIVE and j['videoId'] == job['videoId']
                           and j['format'] == job['format'] for j in self.jobs.values()):
                        return 409, {'error': 'Трек уже в очереди.'}
                    job.pop('error', None)
                    job.update(state='queued', downloaded=0, total=None)
                else:
                    return 409, {'error': 'Состояние задачи изменилось.'}
            self._save()
            self._wake()
            return 200, self._snapshot()

    def request(self, action, data):
        if not isinstance(data, dict):
            raise ValueError('Expected JSON object')
        if action in ('status', 'queue', 'pause', 'retry', 'cancel', 'clear'):
            return self._control(action, data)
        if action not in ('preview', 'start', 'playlist', 'batch'):
            return 404, {'error': 'Unknown endpoint'}
        playlist = action in ('playlist', 'batch')
        key = (playlist_id if playlist else video_id)(data.get('url'))
        try:
            from yt_dlp import YoutubeDL
        except ImportError:
            return 503, {'error': 'yt-dlp недоступен. Запустите LADO через start.bat.'}
        if action in ('preview', 'playlist'):
            if not self.previews.acquire(False):
                return 429, {'error': 'Повторите запрос позже.'}
            try:
                if not playlist:
                    return 200, preview(key)
                info = playlist_preview(key)
                with self.lock:
                    known = self._known()
                info['known'] = {item['id']: [fmt for fmt in FORMATS if (item['id'], fmt) in known]
                                 for item in info['entries']}
                return 200, info
            except ValueError:
                raise
            except Exception:
                return 502, {'error': 'Не удалось получить данные с YouTube. Проверьте доступ к ссылке.'}
            finally:
                self.previews.release()

        fmt = data.get('format', 'm4a')
        if fmt not in FORMATS:
            raise ValueError('Expected mp3 or m4a')
        folder = options().get('ffmpeg_location')
        if not all(shutil.which(tool, path=folder) for tool in ('ffmpeg', 'ffprobe')):
            return 503, {'error': 'Требуются FFmpeg и FFprobe.'}
        items = data.get('entries') if playlist else [dict(id=key, title=data.get('title', ''))]
        if not isinstance(items, list) or not 1 <= len(items) <= MAX_ENTRIES:
            raise ValueError('Выберите треки плейлиста.')
        album_id = data.get('albumId', 'loose')
        batch = uuid.uuid4().hex
        with self.lock:
            known = self._known()
            pending = []
            for index, item in enumerate(items):
                vid = item['id']
                if not isinstance(vid, str) or not re.fullmatch(r'[A-Za-z0-9_-]{11}', vid):
                    raise ValueError('Некорректный ID видео.')
                title = item.get('title', '')
                if not isinstance(title, str) or len(title) > 200 or any(ord(c) < 32 for c in title):
                    raise ValueError('Укажите название до 200 символов без управляющих знаков.')
                if (vid, fmt) in known or (not self.known and self.exists and self.exists(vid, fmt)):
                    continue
                known.add((vid, fmt))
                job = dict(id=uuid.uuid4().hex, videoId=vid, format=fmt, state='queued',
                           title=title.strip(), batch=batch, albumId=album_id)
                if playlist:
                    job.update(playlistId=key, position=index, playlistTitle=str(data.get('playlistTitle', ''))[:200],
                               displayTitle=str(item.get('displayTitle', ''))[:200])
                pending.append(job)
            if not pending:
                return 409, {'error': 'Все выбранные треки уже в медиатеке или очереди.'}
            if playlist and data.get('newAlbum') and self.create_album:
                album_id = self.create_album(data['newAlbum'])
                for job in pending:
                    job['albumId'] = album_id
            self.jobs.update((job['id'], job) for job in pending)
            try:
                self._save()
            except OSError:
                for job in pending:
                    del self.jobs[job['id']]
                raise
            self._wake()
            return 202, dict(pending[0], count=len(pending), skipped=len(items) - len(pending))

    def _known(self):
        known = self.known() if self.known else set()
        for job in self.jobs.values():
            if job['state'] in ACTIVE or (not self.exists and job['state'] == 'done' and (self.root / job['file']).exists()):
                known.add((job['videoId'], job['format']))
        return known

    def run(self, job):
        def update(**fields):
            with self.lock:
                job.update(fields)

        def progress(event):
            size = event.get('downloaded_bytes', 0)
            if size > LIMIT:
                raise ValueError('Size limit exceeded')
            update(state='converting' if event['status'] == 'finished' else 'loading',
                   downloaded=size, total=event.get('total_bytes') or event.get('total_bytes_estimate'))

        try:
            from yt_dlp import YoutubeDL
            key, fmt = job['videoId'], job['format']
            self.root.mkdir(parents=True, exist_ok=True)
            with tempfile.TemporaryDirectory(dir=self.root) as tmp:
                opts = dict(options(), format='bestaudio/best', max_filesize=LIMIT,
                            match_filter=lambda info, **kw: 'Live' if info.get('is_live') else None,
                            paths={'home': tmp}, outtmpl='audio.%(ext)s', progress_hooks=[progress],
                            postprocessors=[dict(key='FFmpegExtractAudio', preferredcodec=fmt)])
                with YoutubeDL(opts) as ydl:
                    result = ydl.extract_info(watch(key), download=True)
                output = Path(tmp) / f'audio.{fmt}'
                if not 0 < output.stat().st_size <= LIMIT:
                    raise ValueError('Invalid file size')
                original = result.get('title') or key
                title = job['title'] or original
                artist = result.get('channel') or result.get('uploader') or ''
                tag_audio(output, title, artist)
                if self.register:
                    metadata = dict(title=title, originalTitle=original, videoId=key,
                                    artist=artist, duration=result.get('duration') or 0)
                    if 'playlistId' in job:
                        metadata.update(playlistId=job['playlistId'], importBatch=job['batch'], position=job['position'])
                    track, album_id = self.register(output, metadata, job['albumId'])
                    filename = track['filename']
                else:
                    album_id = 'loose'
                    target = available_path(self.root, title, fmt)
                    output.rename(target)
                    filename = target.name
            return dict(state='done', file=filename, title=title, albumId=album_id)
        except Exception:
            return dict(state='error', error='Не удалось загрузить или преобразовать аудио.')
