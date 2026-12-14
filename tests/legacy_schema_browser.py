"""Sprint 16: no page may crash because hosted migrations are not applied yet.

Run after `npm run build`, against a LOCAL database in the hosted schema state:
  psql ... -c "create database d404legacy"
  LEGACY_DATABASE_URL=postgres://postgres@127.0.0.1:5499/d404legacy node --experimental-strip-types scripts/legacy-schema-db.ts
  LEGACY_DATABASE_URL=... CHROMIUM_PATH=/opt/pw-browsers/chromium python3 tests/legacy_schema_browser.py

Signs in as the demo administrator, teacher and student (fictional), visits every navigation
destination plus pages reached by links, and fails on any 5xx response or "Application error".
"""
import os
import secrets
import re
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:4099"
URL = os.environ.get("LEGACY_DATABASE_URL", "")
ADMIN_PASS = secrets.token_urlsafe(32)  # throwaway, this run only
assert re.match(r"^postgres(ql)?://[^@]*@(127\.0\.0\.1|localhost)[:/]", URL), "LEGACY_DATABASE_URL must be a local database"

EXTRA_TEACHER = ["/teacher/grading", "/teacher/reports", "/teacher/security", "/teacher/bell-work", "/teacher/lessons",
                 "/teacher/quarter-setup", "/teacher/roster-import", "/display", "/account"]
EXTRA_STUDENT = ["/crawler/welcome", "/crawler/character", "/crawler/inventory", "/crawler/loot", "/account"]


def crawl(browser, button, home, extra):
    ctx = browser.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    errors, seen, console = [], set(), []
    page.on("pageerror", lambda e: console.append(str(e)[:160]))
    page.goto(BASE + "/")
    form = page.locator("form", has=page.get_by_role("button", name=button)).first
    if form.get_by_label("Administrator passcode").count():
        form.get_by_label("Administrator passcode").fill(ADMIN_PASS)
    form.get_by_role("button", name=button).click()
    page.wait_for_url(BASE + home)
    links = page.locator(".workspace-rail nav a").evaluate_all("(l)=>l.map(a=>a.href)")
    # Pages reached from links on the first pages (student profiles, report previews, details).
    queue = [urlsplit(u).path for u in links] + extra
    for path in list(queue):
        if path in seen:
            continue
        seen.add(path)
        resp = page.goto(BASE + path)
        status = resp.status if resp else 0
        body = page.locator("body").inner_text()
        if status >= 500 or "Application error" in body or "server-side exception" in body:
            errors.append((path, status))
            continue
        if len(seen) < 80:
            for href in page.locator("main a[href^='/teacher/student/'], main a[href^='/crawler/']").evaluate_all("(l)=>l.slice(0,2).map(a=>a.getAttribute('href'))"):
                p = urlsplit(href).path
                if p not in seen and p not in queue:
                    queue.append(p)
    for path in queue:
        if path in seen:
            continue
        seen.add(path)
        resp = page.goto(BASE + path)
        if (resp and resp.status >= 500) or "Application error" in page.locator("body").inner_text():
            errors.append((path, resp.status if resp else 0))
    ctx.close()
    print(button, len(seen), "pages", "errors:", errors, "page errors:", console[:5], flush=True)
    return errors


def main():
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        for name in [".next", "public", "db", "assets", "node_modules", "package.json"]:
            (Path(tmp) / name).symlink_to(ROOT / name)
        env = {k: os.environ[k] for k in ("PATH", "HOME", "TMPDIR") if k in os.environ}
        env.update(AUTO_MIGRATE="false", DEMO_MODE="true", NODE_ENV="production", DATABASE_URL=URL, ADMIN_PASSCODE=ADMIN_PASS)
        server = subprocess.Popen(["node", str(ROOT / "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "4099"], cwd=tmp, env=env)
        try:
            for _ in range(90):
                if server.poll() is not None:
                    raise RuntimeError("Local server exited")
                try:
                    with urlopen(BASE, timeout=20) as r:
                        if r.status == 200:
                            break
                except OSError:
                    time.sleep(1)
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"), args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"])
            issues = crawl(browser, "Enter as Admin", "/teacher", EXTRA_TEACHER + ["/teacher/admin", "/teacher/season-control", "/teacher/studio"])
            issues += crawl(browser, "Enter as Teacher", "/teacher", EXTRA_TEACHER)
            issues += crawl(browser, re.compile("^Crawl as "), "/crawler", EXTRA_STUDENT)
            browser.close()
            assert not issues, issues
            print("Legacy schema: no page crashed", flush=True)
        finally:
            server.terminate()
            server.wait(timeout=30)


if __name__ == "__main__":
    main()
