# Renders the dashboard in headless Chromium and saves screenshots for the README.
# Usage: python3 -m http.server 8137 (from the project root) in one shell, then:
#   python3 scripts/screenshot.py
import os
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

# Headless Chromium in this sandbox needs the egress proxy (env vars) to
# reach the public internet, otherwise the page falls back to the snapshot.
_proxy = os.environ.get("https_proxy") or os.environ.get("HTTPS_PROXY")
_proxy_kwargs = {}
if _proxy:
    u = urlparse(_proxy)
    _proxy_kwargs = {"proxy": {"server": f"{u.scheme}://{u.hostname}:{u.port}",
                               "username": u.username, "password": u.password,
                               "bypass": "localhost,127.0.0.1"}}

with sync_playwright() as p:
    browser = p.chromium.launch(**_proxy_kwargs)
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.goto("http://127.0.0.1:8137/index.html", wait_until="networkidle", timeout=60000)
    page.wait_for_timeout(4000)
    print("status:", page.text_content("#data-status"), "| table:", page.text_content("#table-count"))
    page.screenshot(path="screenshots/dashboard-top.png")
    page.evaluate("document.querySelector('.table-panel').scrollIntoView()")
    page.wait_for_timeout(800)
    page.screenshot(path="screenshots/token-table.png")
    page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
    page.wait_for_timeout(800)
    page.screenshot(path="screenshots/pools.png")
    page.screenshot(path="screenshots/dashboard-full.png", full_page=True)
    browser.close()
    print("screenshots saved")
