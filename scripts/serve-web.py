#!/usr/bin/env python3
"""Static local dev/PWA server for ChiRen (知練).

Serves ./web with exact MIME types for WebAssembly, ES modules, SVG, and PWA manifests.
Default: http://127.0.0.1:4173 (override with HOST / PORT env vars).
"""
import http.server
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "web"
HOST = os.environ.get("HOST", "127.0.0.1")
PORT = int(os.environ.get("PORT", "4173"))

EXTRA_TYPES = {
    ".wasm": "application/wasm",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".webmanifest": "application/manifest+json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".wgsl": "text/plain; charset=utf-8",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
}


class ChiRenHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def guess_type(self, path):
        p = Path(path)
        if p.name == "manifest.json":
            return "application/manifest+json; charset=utf-8"
        ext = p.suffix.lower()
        if ext in EXTRA_TYPES:
            return EXTRA_TYPES[ext]
        return super().guess_type(path)

    def end_headers(self):
        # Allow Service Worker scope across root and prevent stale dev caching.
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("X-Content-Type-Options", "nosniff")
        super().end_headers()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


def main():
    if not ROOT.is_dir():
        print(f"error: web directory not found at {ROOT}", file=sys.stderr)
        sys.exit(1)
    with ReusableTCPServer((HOST, PORT), ChiRenHandler) as httpd:
        print(f"ChiRen PWA serving {ROOT} at http://{HOST}:{PORT}", flush=True)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopping ChiRen server.")


if __name__ == "__main__":
    main()
