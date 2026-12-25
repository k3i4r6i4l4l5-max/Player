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
                jobs = downloads.Downloads(root / 'output')
                opts = downloads.options()
                opts.update(allowed_extractors=['generic'], proxy='')
                link = f'http://127.0.0.1:{source.server_port}/test.wav'
                with patch('downloads.watch', return_value=link), patch('downloads.options', return_value=opts):
                    for fmt in downloads.FORMATS:
                        data = dict(format=fmt, url='https://youtu.be/0123456789A')
                        status, job = jobs.request('start', data)
                        self.assertEqual(status, 202, job)
                        for _ in range(300):
                            _, job = jobs.request('status', job)
                            if job['state'] in ('done', 'error'):
                                break
                            time.sleep(.05)
                        self.assertEqual(job['state'], 'done', job)
                        self.assertGreater((jobs.root / job['file']).stat().st_size, 0)
                        self.assertEqual(jobs.request('start', data)[0], 409)

