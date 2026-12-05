"""Local Python backend. Run: python app.py (no pip packages required)."""
from __future__ import annotations

import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading
from urllib.parse import urlsplit
import webbrowser

from simulation import DEFAULTS, compare, simulate

ROOT = Path(__file__).resolve().parent
# Explicit routes: the server never exposes arbitrary project files.
ASSETS = {
    "/": (ROOT / "templates" / "index.html", "text/html; charset=utf-8"),
    "/static/style.css": (ROOT / "static" / "style.css", "text/css; charset=utf-8"),
    "/static/app.js": (ROOT / "static" / "app.js", "text/javascript; charset=utf-8"),
    "/static/config.js": (ROOT / "static" / "config.js", "text/javascript; charset=utf-8"),
}


class LabHandler(BaseHTTPRequestHandler):
    server_version = "FlowLab/1.0"

    def send_content(self, status, content, content_type):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(content)

    def send_json(self, status, payload):
        content = json.dumps(payload, ensure_ascii=False, allow_nan=False,
                             separators=(",", ":")).encode("utf-8")
        self.send_content(status, content, "application/json; charset=utf-8")

    def do_GET(self):
        route = urlsplit(self.path).path
        if route == "/api/health":
            return self.send_json(200, {"ok": True, "engine": "Python", "offline": True})
        if route == "/api/defaults":
            return self.send_json(200, DEFAULTS)
        if route in ASSETS:
            path, content_type = ASSETS[route]
            try:
                return self.send_content(200, path.read_bytes(), content_type)
            except OSError:
                return self.send_json(500, {"error": "Missing project file. Extract the complete folder first."})
        if route == "/favicon.ico":
            return self.send_content(204, b"", "image/x-icon")
        return self.send_json(404, {"error": "Route not found."})

    def do_POST(self):
        route = urlsplit(self.path).path
        if route not in ("/api/simulate", "/api/compare"):
            return self.send_json(404, {"error": "Route not found."})
        try:
            if self.headers.get_content_type() != "application/json":
                return self.send_json(415, {"error": "Send application/json."})
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 32768:
                return self.send_json(413, {"error": "Send a JSON body smaller than 32 KB."})
            payload = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(payload, dict):
                raise ValueError("Request must be a JSON object.")
            if route == "/api/simulate":
                result = simulate(payload.get("config", payload))
            else:
                result = compare(payload.get("config", {}), payload.get("baseline", {}))
        except (ValueError, TypeError, UnicodeDecodeError) as exc:
            return self.send_json(400, {"error": str(exc)})
        return self.send_json(200, result)

    def log_message(self, message, *args):
        # Keep the terminal quiet while sliders issue local calculations.
        pass


def create_server(port=8000):
    return ThreadingHTTPServer(("127.0.0.1", port), LabHandler)


def main():
    parser = argparse.ArgumentParser(description="Run the offline Smart Production Line Lab.")
    parser.add_argument("--port", type=int, default=8000, help="Local port (default: 8000).")
    parser.add_argument("--no-browser", action="store_true", help="Do not open the browser automatically.")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("Port must be from 1 to 65535.")
    try:
        server = create_server(args.port)
    except OSError as exc:
        print(f"Cannot start the lab: {exc}\nTry: python app.py --port 8001")
        return 1
    url = f"http://127.0.0.1:{args.port}/"
    print(f"\nFLOW LAB - Smart Production Line Lab\n\nOpen: {url}\n")
    print("Python computes the simulation. Your browser displays the controls and graphs.")
    print("Works offline. Keep this terminal open. Press Ctrl+C to stop.\n")
    if not args.no_browser:
        threading.Timer(0.7, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nLab stopped.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
