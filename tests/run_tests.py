#!/usr/bin/env python3
"""Headless browser test runner for tests/test-runner.html."""

import functools
import http.server
import os
import re
import shutil
import socketserver
import subprocess
import sys
import threading


def find_browser():
    for candidate in ("chromium", "google-chrome", "chromium-browser"):
        path = shutil.which(candidate)
        if path:
            return path
    return None


def main():
    repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    browser = find_browser()
    if not browser:
        print("Error: No headless Chromium/Chrome binary found.", file=sys.stderr)
        sys.exit(1)

    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=repo_root
    )

    class QuietServer(socketserver.TCPServer):
        allow_reuse_address = True

    with QuietServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        thread = threading.Thread(target=httpd.serve_forever, daemon=True)
        thread.start()

        url = f"http://127.0.0.1:{port}/tests/test-runner.html"
        proc = subprocess.run(
            [
                browser,
                "--headless",
                "--no-sandbox",
                "--disable-gpu",
                "--virtual-time-budget=3000",
                "--dump-dom",
                url,
            ],
            capture_output=True,
            text=True,
            timeout=20,
        )
        httpd.shutdown()

    if proc.returncode != 0:
        print(proc.stderr, file=sys.stderr)
        sys.exit(proc.returncode)

    items = re.findall(r'<li class="(pass|fail)">(.*?)</li>', proc.stdout)
    if not items:
        print("Error: No test results found in DOM output.", file=sys.stderr)
        sys.exit(1)

    passed = 0
    failed = 0
    for status, text in items:
        print(text)
        if status == "pass":
            passed += 1
        else:
            failed += 1

    print(f"\nSummary: {passed} passed, {failed} failed")
    sys.exit(1 if failed > 0 else 0)


if __name__ == "__main__":
    main()
