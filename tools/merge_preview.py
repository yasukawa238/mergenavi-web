"""Serve the GOAL 03 preview on IPv4 loopback."""

import argparse
import json
import re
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
LEAFLET_ASSETS = {
    "/merge/vendor/leaflet/leaflet.js": ("merge/vendor/leaflet/leaflet.js", "text/javascript"),
    "/merge/vendor/leaflet/leaflet.css": ("merge/vendor/leaflet/leaflet.css", "text/css"),
}
GSI_IMAGES = "img-src https://maps.gsi.go.jp/xyz/std/ https://maps.gsi.go.jp/xyz/seamlessphoto/"
SHA = re.compile(r"[a-f0-9]{40}")
POLICY = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"


def revision_label(root):
    if (root / ".git").exists():
        try:
            def git(*args):
                return subprocess.check_output(["git", "-C", str(root), *args], stderr=subprocess.DEVNULL,
                                               text=True, encoding="utf-8", timeout=3).strip()
            if Path(git("rev-parse", "--show-toplevel")).resolve() == root.resolve():
                sha = git("rev-parse", "--verify", "HEAD^{commit}")
                if SHA.fullmatch(sha):
                    return sha + " (Git)"
        except (OSError, subprocess.SubprocessError, ValueError):
            pass
    try:
        metadata = json.loads((root / "release-version.json").read_text(encoding="utf-8"))
        sha = metadata.get("commit") if isinstance(metadata, dict) else None
        if isinstance(sha, str) and SHA.fullmatch(sha):
            return sha + " (release-version.json)"
    except (OSError, ValueError):
        pass
    return "SHA unknown"


class Preview(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}":
            self.send_error(403)
            return
        path = urlsplit(self.path).path
        policy = POLICY
        if path == "/merge/version.mjs":
            payload = ("export default " + json.dumps(self.server.commit) + ";").encode()
            media = "text/javascript"
        elif path == "/map" and self.server.gsi_map:
            html = (ROOT / "merge/index.html").read_text(encoding="utf-8")
            access = "true" if self.server.gsi_tile_access else "false"
            html = html.replace("<body>", f'<body data-gsi-map="true" data-gsi-tile-access="{access}">', 1)
            if self.server.gsi_tile_access:
                html = html.replace("connect-src 'none';", f"connect-src 'none'; {GSI_IMAGES};", 1)
                policy += "; " + GSI_IMAGES
            html = html.replace('<script type="module"', '<link rel="stylesheet" href="/merge/vendor/leaflet/leaflet.css">\n'
                                '<script defer src="/merge/vendor/leaflet/leaflet.js"></script>\n<script type="module"', 1)
            payload, media = html.encode(), "text/html"
        elif path in LEAFLET_ASSETS and self.server.gsi_map:
            name, media = LEAFLET_ASSETS[path]
            payload = (ROOT / name).read_bytes()
        elif path in ASSETS:
            name, media = ASSETS[path]
            payload = (ROOT / name).read_bytes()
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header("Content-Type", media + "; charset=UTF-8")
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Content-Security-Policy", policy)
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(payload)


def make_server(port, gsi_map=False, gsi_tile_access=False):
    server = ThreadingHTTPServer(("127.0.0.1", port), Preview)
    server.commit = revision_label(ROOT)
    server.gsi_map = gsi_map
    server.gsi_tile_access = gsi_tile_access
    return server


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--gsi-map", action="store_true", help="enable the opt-in /map page")
    parser.add_argument("--gsi-tile-access-confirmed", action="store_true",
                        help="permit GSI images after verifying tile terms and allowed viewing area")
    args = parser.parse_args()
    if args.gsi_tile_access_confirmed and not args.gsi_map:
        parser.error("--gsi-tile-access-confirmed requires --gsi-map")
    with make_server(args.port, args.gsi_map, args.gsi_tile_access_confirmed) as server:
        print(f"http://127.0.0.1:{server.server_port}/", flush=True)
        if args.gsi_map:
            print(f"GSI map (opt-in): http://127.0.0.1:{server.server_port}/map", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
