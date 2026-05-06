"""Local HTTP server with /api/tracks endpoint and static file serving."""
import http.server
import json
import mimetypes
import os
import sys
from http.server import HTTPServer

DEFAULT_PORT = 8000
AUDIO_EXTENSIONS = {'.wav', '.mp3', '.ogg', '.flac'}
CORS_HEADERS = {'Access-Control-Allow-Origin': '*'}

ROOT = os.path.realpath(os.path.dirname(__file__))


class Handler(http.server.BaseHTTPRequestHandler):

    def log_message(self, fmt, *args):  # suppress default logging
        pass

    def _send_cors(self):
        for k, v in CORS_HEADERS.items():
            self.send_header(k, v)

    def _send_json(self, data, status=200):
        body = json.dumps(data).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self._send_cors()
        self.end_headers()
        self.wfile.write(body)

    def _send_error(self, status, message=''):
        body = message.encode('utf-8') if message else b''
        self.send_response(status)
        self.send_header('Content-Type', 'text/plain')
        self.send_header('Content-Length', str(len(body)))
        self._send_cors()
        self.end_headers()
        self.wfile.write(body)

    def _resolve_path(self, url_path):
        """Resolve URL path to filesystem path; return None if traversal detected."""
        # Strip query string
        url_path = url_path.split('?')[0]
        # Normalize percent-encoding via os.path, then realpath
        rel = os.path.normpath(url_path.lstrip('/'))
        if rel == '.':
            rel = 'index.html'
        candidate = os.path.realpath(os.path.join(ROOT, rel))
        if not candidate.startswith(ROOT + os.sep) and candidate != ROOT:
            return None
        return candidate

    def do_GET(self):
        path = self.path.split('?')[0]

        if path == '/api/tracks':
            self._handle_tracks()
            return

        if path == '/':
            self._serve_file(os.path.join(ROOT, 'index.html'))
            return

        resolved = self._resolve_path(path)
        if resolved is None:
            self._send_error(400, 'Bad Request')
            return

        self._serve_file(resolved)

    def _handle_tracks(self):
        audio_dir = os.path.join(ROOT, 'audio')
        tracks = []
        if os.path.isdir(audio_dir):
            for name in sorted(os.listdir(audio_dir)):
                ext = os.path.splitext(name)[1].lower()
                if ext in AUDIO_EXTENSIONS:
                    tracks.append('audio/' + name)
        self._send_json(tracks)

    def _serve_file(self, filepath):
        if not os.path.isfile(filepath):
            self._send_error(404, 'Not Found')
            return
        mime, _ = mimetypes.guess_type(filepath)
        mime = mime or 'application/octet-stream'
        with open(filepath, 'rb') as f:
            data = f.read()
        self.send_response(200)
        self.send_header('Content-Type', mime)
        self.send_header('Content-Length', str(len(data)))
        self._send_cors()
        self.end_headers()
        self.wfile.write(data)


def make_server(host='', port=DEFAULT_PORT):
    return HTTPServer((host, port), Handler)


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    server = make_server('', port)
    print(f'Serving on http://localhost:{port}  (Ctrl+C to stop)')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
