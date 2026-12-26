import json
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import server


class LauncherTests(unittest.TestCase):
    def test_exhausted_range(self):
        real = server.PlayerServer
        attempts = []

        def bind(address, handler):
            attempts.append(address[1])
            if address[1]:
                raise OSError(server.errno.EADDRINUSE, 'busy')
            return real(address, handler)

        with tempfile.TemporaryDirectory() as root, patch.object(server, 'PlayerServer', bind):
            with server.make_server(8765, root, fallback=True) as instance:
                self.assertGreater(instance.server_port, 0)
                self.assertEqual(attempts, [*range(8765, 8785), 0])

    def test_second_launch_reuses_server_before_build_and_recovers_after_exit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ('server.py', 'downloads.py'):
                shutil.copyfile(server.ROOT / name, root / name)
            command = [sys.executable, 'server.py', '--port', '0', '--auto-port']
            marker = root / 'library' / '.lado.json'
            previous = None
            for _ in range(2):
                primary = subprocess.Popen(command, cwd=root, stdout=subprocess.DEVNULL)
                try:
                    deadline = time.monotonic() + 10
                    while time.monotonic() < deadline:
                        port = server.running_port(marker)
                        if port:
                            break
                        self.assertIsNone(primary.poll())
                        time.sleep(.1)
                    self.assertTrue(port)
                    instance = json.loads(marker.read_text())['instance']
                    self.assertNotEqual(instance, previous)
                    previous = instance
                    again = subprocess.run([*command, '--build'], cwd=root, timeout=8,
                                           capture_output=True, text=True)
                    self.assertEqual(again.returncode, 0, again.stderr)
                    self.assertIn(f'http://127.0.0.1:{port}', again.stdout)
                    self.assertIn('already running', again.stdout)
                finally:
                    primary.terminate()
                    primary.wait(timeout=5)
