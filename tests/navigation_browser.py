"""Run after npm run build. Requires Python Playwright and Chromium."""
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import urlopen
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BASE = "http://127.0.0.1:4098"
SIZES = [(1440, 900), (820, 1180), (390, 844)]


def exercise(browser, teacher):
    context = browser.new_context(has_touch=True,viewport={"width": 1440, "height": 900})
    page = context.new_page()
    home = "/teacher" if teacher else "/crawler"
    page.goto(BASE + home)
    expect(page.get_by_role("button", name="Enter as Teacher")).to_be_visible()
    login = page.get_by_role("button", name="Enter as Teacher" if teacher else re.compile("^Crawl as ")).first
    login.click()
    page.wait_for_url(BASE + home)
    nav = page.locator(".workspace-rail nav")
    groups = nav.locator(".group-trigger")
    expect(groups).to_have_count(7 if teacher else 8)
    destinations = []
    for group in groups.all():
        group.focus()
        group.press("Enter")
        expect(group).to_have_attribute("aria-expanded", "true")
        destinations.extend(nav.locator(".group-items:visible a").evaluate_all("(links)=>links.map(a=>a.href)"))
        group.press("Escape")
        expect(group).to_be_focused()
    if teacher:
        select = page.get_by_role("combobox", name="Classroom", exact=True)
        value = select.locator("option").last.get_attribute("value")
        select.select_option(value)
        page.wait_for_url(re.compile("c=" + value))
        page.goto(BASE + "/teacher/seating")
        expect(select).to_have_value(value)
        page.reload()
        expect(select).to_have_value(value)
        page.goto(BASE + "/teacher/admin")
        page.wait_for_url(BASE + home)
    page.goto(BASE + ("/crawler/checkpoint" if teacher else "/teacher/rosters"))
    page.wait_for_url(BASE + home)
    errors = []
    for url in destinations:
        response = page.goto(url)
        if (response and response.status >= 400) or page.get_by_text("Application error:", exact=False).count():
            errors.append(("route", urlsplit(url).path))
            continue
        fragment = urlsplit(url).fragment
        if fragment and not page.locator('[id="'+fragment+'"]').count():
            errors.append(("fragment", fragment))
        for width,height in SIZES:
            page.set_viewport_size({"width":width,"height":height})
            overflow = page.evaluate("Math.max(0,document.documentElement.scrollWidth-innerWidth)")
            if overflow > 1:
                print(page.evaluate("""Array.from(document.querySelectorAll('main *')).filter(e=>e.getBoundingClientRect().right>innerWidth+1 && !e.closest('.table-wrap')).slice(0,6).map(e=>[e.tagName,e.className,e.textContent.slice(0,24)])"""), flush=True)
                errors.append(("overflow",urlsplit(url).path,width,overflow))
    for width,height in SIZES[1:]:
        page.set_viewport_size({"width":width,"height":height})
        page.goto(BASE+home)
        opener=page.get_by_role("button",name="Menu",exact=True)
        opener.tap()
        dialog=page.get_by_role("dialog")
        group=dialog.get_by_role("button",name="Learning")
        group.tap()
        link=dialog.get_by_role("link",name="Check for Understanding" if teacher else "Live Checkpoint",exact=True)
        target=link.get_attribute("href")
        link.tap()
        page.wait_for_url(BASE+target)
        expect(dialog).not_to_be_visible()
        expect(page.get_by_role("heading",level=1)).to_be_visible()
        page.go_back()
        page.wait_for_url(BASE+home)
        page.go_forward()
        expect(page.get_by_role("navigation",name="Breadcrumb")).to_contain_text("Learning")
        opener.tap()
        dialog.get_by_role("button",name=re.compile("^Close ")).press("Escape")
        expect(dialog).not_to_be_visible()
        expect(opener).to_be_focused()
    if not teacher:
        page.goto(BASE+"/crawler/codex?tab=achievement")
        expect(page.get_by_role("tab",selected=True)).to_contain_text("Achievements")
        page.get_by_role("tab",selected=True).press("ArrowRight")
        expect(page.get_by_role("tab",selected=True)).to_contain_text("Titles")
        page.go_back()
        expect(page.get_by_role("tab",selected=True)).to_contain_text("Achievements")
    print(home, len(destinations), "destinations checked", errors, flush=True)
    page.goto(BASE+home)
    if teacher:
        page.get_by_role("button",name="Sign out",exact=True).click()
    else:
        page.get_by_role("button",name="Menu",exact=True).tap()
        dialog=page.get_by_role("dialog")
        dialog.get_by_role("button",name="Profile",exact=True).tap()
        dialog.get_by_role("button",name="Sign Out",exact=True).tap()
    page.wait_for_url(BASE+"/")
    page.goto(BASE+home)
    page.wait_for_url(BASE+"/")
    context.close()
    return errors


def main():
    # The server runs from an empty directory with only build assets linked.
    # It cannot load the checkout's environment files or embedded database.
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        for name in [".next","public","db","node_modules","package.json"]:
            (Path(tmp)/name).symlink_to(ROOT/name)
        env={k:os.environ[k] for k in ("PATH","HOME","TMPDIR") if k in os.environ}
        env.update(AUTO_MIGRATE="false",DEMO_MODE="true",NODE_ENV="production")
        server=subprocess.Popen(["node",str(ROOT/"node_modules/next/dist/bin/next"),"start","-H","127.0.0.1","-p","4098"],cwd=tmp,env=env)
        try:
            for _ in range(90):
                if server.poll() is not None:
                    raise RuntimeError("Local server exited")
                try:
                    with urlopen(BASE,timeout=20) as r:
                        if r.status==200: break
                except OSError:
                    time.sleep(1)
            browser=pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=["--no-sandbox","--disable-dev-shm-usage","--disable-gpu"])
            issues=exercise(browser,True)+exercise(browser,False)
            admin=browser.new_page(viewport={"width":1440,"height":900})
            admin.goto(BASE)
            admin.get_by_role("button",name="Enter as Admin").click()
            admin.wait_for_url(BASE+"/teacher")
            admin.get_by_role("button",name="Administration",exact=True).click()
            admin.get_by_role("link",name="Demo Controls").click()
            expect(admin.get_by_role("heading",name="Demo Controls",exact=True)).to_be_visible()
            admin.goto(BASE+"/teacher/season-control")
            expect(admin.get_by_role("heading",name="Automation Center",exact=True)).to_be_visible()
            admin.get_by_label("Start",exact=True).fill("2026-01-05")
            admin.get_by_label("End",exact=True).fill("2026-12-31")
            admin.get_by_label("Holidays and break dates, one per line").fill("2026-01-19")
            admin.get_by_role("button",name="Generate nine weeks").click()
            admin.get_by_label("Manual week override").select_option("3")
            admin.get_by_role("button",name="Save calendar",exact=True).click()
            expect(admin.get_by_role("status")).to_contain_text("Calendar saved")
            admin.reload()
            expect(admin.get_by_label("Manual week override")).to_have_value("3")
            admin.get_by_label("Pause automatic processing").check()
            admin.get_by_role("button",name="Save calendar",exact=True).click()
            expect(admin.get_by_role("status")).to_contain_text("Calendar saved")
            admin.reload()
            expect(admin.get_by_label("Pause automatic processing")).to_be_checked()
            admin.get_by_role("button",name="Dry run saved calendar").click()
            expect(admin.get_by_role("status")).to_contain_text("events")
            for width,height in SIZES:
                admin.set_viewport_size({"width":width,"height":height})
                assert admin.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert admin.request.post(BASE+"/api/season/reconcile").status==401
            print("Season Control calendar, pause, dry run, scheduler rejection and responsive checks passed",flush=True)
            browser.close()
            assert not issues, issues
        finally:
            server.terminate()
            server.wait(timeout=30)


if __name__=="__main__":
    main()
