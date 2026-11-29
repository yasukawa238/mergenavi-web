"""Serve only the GOAL 03 synthetic preview on IPv4 loopback."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import subprocess
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
ASSETS = {"/": ("merge/index.html", "text/html"), "/merge/index.html": ("merge/index.html", "text/html"),
          "/merge/screen.css": ("merge/screen.css", "text/css")}
for path in ("merge", "common", "common/vendor"):
    for file in (ROOT / path).glob("*.mjs"):
        name = file.relative_to(ROOT).as_posix()
        ASSETS["/" + name] = (name, "text/javascript")
POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        if path == "/merge/version.mjs":
            payload = f'export default "{self.server.commit}";'.encode()
            media = "text/javascript"
        elif path in ASSETS:
            name, media = ASSETS[path]
            payload = (ROOT / name).read_bytes()
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", media + "; charset=UTF-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Content-Security-Policy", POLICY)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)


def make_server(port):
    server = ThreadingHTTPServer(("127.0.0.1", port), Preview)
    server.commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    with make_server(parser.parse_args().port) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        server.serve_forever()
