import importlib.util
import tempfile
import threading
import time
import unittest
import wave
from contextlib import ExitStack
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

import downloads
from server import Library


class DownloadTests(unittest.TestCase):
    def test_links(self):
        for url in ('https://youtu.be/0123456789A?t=1',
                    'https://www.youtube.com/watch?v=0123456789A&list=abc',
                    'https://youtube.com/shorts/0123456789A'):
            self.assertEqual(downloads.video_id(url), '0123456789A')
        for url in ('file:///x', 'https://youtube.com@localhost/watch?v=0123456789A',
                    'https://youtube.com/playlist?list=x', 'https://youtu.be/../x'):
            with self.assertRaises(ValueError):
                downloads.video_id(url)

    def test_safe_paths_and_conflicts(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.assertEqual(downloads.available_path(root, 'CON', 'mp3').name, '_CON.mp3')
            target = downloads.available_path(root, '../трек: 1?', 'm4a')
            self.assertEqual(target.parent, root)
            self.assertEqual(target.name, '.._трек_ 1_.m4a')
            target.touch()
            self.assertEqual(downloads.available_path(root, '../трек: 1?', 'm4a').name, '.._трек_ 1_ (2).m4a')

    @unittest.skipUnless(importlib.util.find_spec('yt_dlp'), 'requires yt-dlp')
    def test_conversion(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with wave.open(str(root / 'test.wav'), 'wb') as sound:
                sound.setparams((1, 2, 44100, 0, 'NONE', ''))
                sound.writeframes(bytes(88200))
            handler = partial(SimpleHTTPRequestHandler, directory=tmp)
            with ThreadingHTTPServer(('127.0.0.1', 0), handler) as source, ExitStack() as stack:
                threading.Thread(target=source.serve_forever, daemon=True).start()
                stack.callback(source.shutdown)
                library = Library(root / 'library')
                library.bootstrap([])
                jobs = downloads.Downloads(library.root / 'downloads', library.register_download, library.has_download)
                opts = downloads.options()
                opts.update(allowed_extractors=['generic'], proxy='')
                link = f'http://127.0.0.1:{source.server_port}/test.wav'
                with patch('downloads.watch', return_value=link), patch('downloads.options', return_value=opts):
                    for fmt in downloads.FORMATS:
                        data = dict(format=fmt, url='https://youtu.be/0123456789A')
                        if fmt == 'mp3':
                            data['title'] = 'Мой трек: тест'
                        status, job = jobs.request('start', data)
                        self.assertEqual(status, 202, job)
                        for _ in range(300):
                            _, job = jobs.request('status', job)
                            if job['state'] in ('done', 'error'):
                                break
                            time.sleep(.05)
                        self.assertEqual(job['state'], 'done', job)
                        self.assertGreater((jobs.root / job['file']).stat().st_size, 0)
                        from mutagen import File
                        expected = data.get('title', 'test')
                        self.assertEqual(job['title'], expected)
                        self.assertEqual(job['file'], expected.replace(':', '_') + '.' + fmt)
                        self.assertEqual(File(jobs.root / job['file'], easy=True)['title'], [expected])
                        track = Library(library.root).loose['tracks'][0]
                        self.assertEqual(track['title'], expected)
                        self.assertEqual(track['originalTitle'], 'test')
                        self.assertEqual(track['videoId'], '0123456789A')
                        self.assertEqual(jobs.request('start', data)[0], 409)
