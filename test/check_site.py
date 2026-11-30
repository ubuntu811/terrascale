#!/usr/bin/env python3
"""
Black-box smoke test for the terra-scale site.

Serves html/ locally with the exact CSP header pulled live from html/.htaccess
(so the test can't silently drift out of sync with what's actually deployed),
loads each page in a real Chromium engine, and checks for the failure classes
that have actually bitten this project:

  - CSP violations (inline style/script, blocked external origins)
  - Silent JS failures (e.g. a bad import map killing the whole module graph)
  - Accidental external-CDN regressions (fonts/three.js should stay self-hosted)
  - The calculator actually computing something, not just sitting at defaults

Run with the playwright venv:
    ~/.venvs/playwright/bin/python3 test/check_site.py
"""
import functools
import http.server
import re
import sys
import threading
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

REPO_ROOT = Path(__file__).resolve().parent.parent
HTML_DIR = REPO_ROOT / "html"
HTACCESS = HTML_DIR / ".htaccess"
PORT = 8942

failures = []


def check(name, condition, detail=""):
    status = "PASS" if condition else "FAIL"
    print(f"[{status}] {name}" + (f" — {detail}" if detail and not condition else ""))
    if not condition:
        failures.append(name)


def load_csp_from_htaccess():
    text = HTACCESS.read_text()
    m = re.search(r'Header always set Content-Security-Policy "([^"]+)"', text)
    if not m:
        raise RuntimeError(f"Could not find a Content-Security-Policy header in {HTACCESS}")
    return m.group(1)


def make_handler(csp):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def end_headers(self):
            self.send_header("Content-Security-Policy", csp)
            super().end_headers()

        def log_message(self, *a):
            pass  # keep test output focused on our own PASS/FAIL lines

    return Handler


def start_server(csp):
    handler = functools.partial(make_handler(csp), directory=str(HTML_DIR))
    server = http.server.HTTPServer(("127.0.0.1", PORT), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    return server


def check_page(browser, base_url, path, label, deep_checks=False):
    page = browser.new_page(viewport={"width": 1400, "height": 900})
    console_msgs, page_errors, external = [], [], []

    page.on("console", lambda m: console_msgs.append(m.text))
    page.on("pageerror", lambda e: page_errors.append(str(e)))
    page.on(
        "request",
        lambda r: external.append(r.url)
        if urlparse(r.url).hostname not in ("127.0.0.1", "localhost")
        else None,
    )

    page.goto(base_url + path, wait_until="networkidle")
    page.wait_for_timeout(1200)

    csp_violations = [m for m in console_msgs if "Content Security Policy" in m]
    check(f"{label}: no CSP violations", not csp_violations, "; ".join(csp_violations))
    check(f"{label}: no uncaught JS errors", not page_errors, "; ".join(page_errors))
    check(f"{label}: no third-party network requests", not external, "; ".join(external))

    if deep_checks:
        price = page.inner_text("#priceOut")
        check("index: price actually computed (not stuck at default)", price != "€0", price)

        rows = page.eval_on_selector_all("#cutlistBody tr", "els => els.length")
        check("index: cut list populated", rows > 0, f"{rows} rows")

        try:
            canvas_ok = page.eval_on_selector(
                "#canvas-wrap canvas", "c => c.width > 0 && c.height > 0"
            )
        except Exception:
            canvas_ok = False
        check("index: 3D canvas has real pixel dimensions", bool(canvas_ok))

    page.close()


def main():
    csp = load_csp_from_htaccess()
    print(f"Using CSP from .htaccess:\n  {csp}\n")

    server = start_server(csp)
    time.sleep(0.3)
    base_url = f"http://127.0.0.1:{PORT}"

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch()
            check_page(browser, base_url, "/", "index", deep_checks=True)
            check_page(browser, base_url, "/corns/", "corns")
            check_page(browser, base_url, "/mouse_sim.html", "mouse_sim")
            check_page(browser, base_url, "/mouse_sim", "mouse_sim (short address)")
            check_page(browser, base_url, "/mouse_study.html", "mouse_study")
            browser.close()
    finally:
        server.shutdown()

    print()
    if failures:
        print(f"{len(failures)} check(s) failed: {', '.join(failures)}")
        sys.exit(1)
    print("All checks passed.")


if __name__ == "__main__":
    main()
