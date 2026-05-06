"""Integration tests for serve.py — spins up a real server on a random port."""
import json
import os
import socket
import sys
import threading
import time
import unittest
import urllib.error
import urllib.request


def _find_free_port():
    with socket.socket() as s:
        s.bind(('', 0))
        return s.getsockname()[1]


def _wait_for_server(host, port, timeout=5.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with socket.create_connection((host, port), timeout=0.1):
                return True
        except OSError:
            time.sleep(0.05)
    return False


class ServeTests(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        # Import serve module dynamically; fail gracefully if missing
        import importlib.util
        spec_path = os.path.join(os.path.dirname(__file__), 'serve.py')
        spec = importlib.util.spec_from_file_location('serve', spec_path)
        cls.serve_mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.serve_mod)

        cls.port = _find_free_port()
        cls.host = '127.0.0.1'
        cls.base_url = f'http://{cls.host}:{cls.port}'

        # Start server in background thread
        cls.server = cls.serve_mod.make_server(cls.host, cls.port)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        assert _wait_for_server(cls.host, cls.port), 'Server did not start in time'

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()

    def _get(self, path, follow_redirects=True):
        url = self.base_url + path
        req = urllib.request.Request(url)
        try:
            with urllib.request.urlopen(req) as resp:
                return resp.status, dict(resp.headers), resp.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read()

    # --- /api/tracks ---

    def test_api_tracks_status_200(self):
        status, _, _ = self._get('/api/tracks')
        self.assertEqual(status, 200)

    def test_api_tracks_content_type_json(self):
        _, headers, _ = self._get('/api/tracks')
        ct = headers.get('Content-type', headers.get('Content-Type', ''))
        self.assertIn('application/json', ct)

    def test_api_tracks_returns_json_array(self):
        _, _, body = self._get('/api/tracks')
        data = json.loads(body)
        self.assertIsInstance(data, list)

    def test_api_tracks_cors_header(self):
        _, headers, _ = self._get('/api/tracks')
        acao = headers.get('Access-control-allow-origin',
                           headers.get('Access-Control-Allow-Origin', ''))
        self.assertEqual(acao, '*')

    # --- / (index) ---

    def test_root_status_200(self):
        status, _, _ = self._get('/')
        self.assertEqual(status, 200)

    def test_root_content_type_html(self):
        _, headers, _ = self._get('/')
        ct = headers.get('Content-type', headers.get('Content-Type', ''))
        self.assertIn('text/html', ct)

    def test_root_cors_header(self):
        _, headers, _ = self._get('/')
        acao = headers.get('Access-control-allow-origin',
                           headers.get('Access-Control-Allow-Origin', ''))
        self.assertEqual(acao, '*')

    # --- 404 ---

    def test_unknown_path_404(self):
        status, _, _ = self._get('/this_does_not_exist_xyz.txt')
        self.assertEqual(status, 404)

    # --- path traversal ---

    def test_path_traversal_rejected(self):
        status, _, _ = self._get('/../etc/passwd')
        self.assertIn(status, (400, 404))

    def test_path_traversal_encoded_rejected(self):
        status, _, _ = self._get('/%2e%2e%2fetc%2fpasswd')
        self.assertIn(status, (400, 404))


if __name__ == '__main__':
    unittest.main()
