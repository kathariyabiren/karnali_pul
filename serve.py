"""Serve the local walkthrough without caching its development assets."""

import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        # Mirror Cloudflare Pages' extensionless comparison URL.
        if self.path.split("?", 1)[0] == "/compare":
            self.path = "/compare.html"
        # Discard timestamps left by older runs of python -m http.server.
        del self.headers["If-Modified-Since"]
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--bind", default="127.0.0.1", help="IPv4 address to listen on")
    parser.add_argument("--port", type=int, default=4173)
    args = parser.parse_args()

    directory = Path(__file__).resolve().parent / "dist"
    handler = partial(PreviewHandler, directory=str(directory))
    with ThreadingHTTPServer((args.bind, args.port), handler) as server:
        host = "localhost" if args.bind == "127.0.0.1" else args.bind
        print(f"Karnali Bridge Walk: http://{host}:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("\nPreview stopped.")


if __name__ == "__main__":
    main()
