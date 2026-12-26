"""Single-video YouTube imports and audio metadata."""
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


class Downloads:
    def __init__(self, root, register=None, exists=None):
        self.root = root
        self.register = register
        self.exists = exists
        self.lock = threading.Lock()
        self.jobs = {}
        self.previews = threading.BoundedSemaphore(2)

    def request(self, action, data):
        if not isinstance(data, dict):
            raise ValueError('Expected JSON object')
        if action == 'status':
            with self.lock:
                job = self.jobs.get(data.get('id'))
                return (200, job.copy()) if job else (404, {'error': 'Unknown job'})
        if action not in ('preview', 'start'):
            return 404, {'error': 'Unknown endpoint'}
        key = video_id(data.get('url'))
        try:
            from yt_dlp import YoutubeDL
        except ImportError:
            return 503, {'error': 'yt-dlp недоступен. Запустите LADO через start.bat.'}
        if action == 'preview':
            if not self.previews.acquire(False):
                return 429, {'error': 'Повторите запрос позже.'}
            try:
                return 200, preview(key)
            except Exception:
                return 502, {'error': 'Не удалось получить данные видео с YouTube.'}
            finally:
                self.previews.release()

        fmt = data.get('format', 'm4a')
        title = data.get('title', '')
        if not isinstance(title, str) or len(title) > 200 or any(ord(c) < 32 for c in title):
            raise ValueError('Укажите название до 200 символов без управляющих знаков.')
        if fmt not in FORMATS:
            raise ValueError('Expected mp3 or m4a')
        folder = options().get('ffmpeg_location')
        if not all(shutil.which(tool, path=folder) for tool in ('ffmpeg', 'ffprobe')):
            return 503, {'error': 'Требуются FFmpeg и FFprobe.'}
        with self.lock:
            if any(j['state'] in ('loading', 'converting') for j in self.jobs.values()):
                return 409, {'error': 'Дождитесь окончания загрузки.'}
            if self.exists and self.exists(key, fmt):
                return 409, {'error': 'Трек уже есть в медиатеке.'}
            if not self.exists and any(j['videoId'] == key and j['format'] == fmt and
                    j['state'] == 'done' and (self.root / j['file']).exists() for j in self.jobs.values()):
                return 409, {'error': 'Файл уже загружен.'}
            if len(self.jobs) >= 100:
                self.jobs.pop(next(iter(self.jobs)))
            job = dict(id=uuid.uuid4().hex, videoId=key, format=fmt, state='loading',
                       title=title.strip(), albumId=data.get('albumId', 'loose'))
            self.jobs[job['id']] = job
            threading.Thread(target=self.run, args=(job,), daemon=True).start()
            return 202, job.copy()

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
                    track, album_id = self.register(output, metadata, job['albumId'])
                    filename = track['filename']
                else:
                    album_id = 'loose'
                    target = available_path(self.root, title, fmt)
                    output.rename(target)
                    filename = target.name
            update(state='done', file=filename, title=title, albumId=album_id)
        except Exception:
            update(state='error', error='Не удалось загрузить или преобразовать аудио.')
