"""Production-build, fictional isolated DB checks. Run with CHROMIUM_PATH if needed."""
import json,os,subprocess,tempfile,time,re
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
OUT=ROOT/'docs/sprint11'
BASE='http://127.0.0.1:4111'
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as p:
    for name in ['.next','public','db','node_modules','package.json']:
        (Path(tmp)/name).symlink_to(ROOT/name)
    env={k:os.environ[k] for k in ['PATH','HOME','TMPDIR'] if k in os.environ}
    env.update(AUTO_MIGRATE='false',DEMO_MODE='true',NODE_ENV='production')
    fixture=subprocess.check_output(['node','--experimental-strip-types',str(OUT/'fixture.ts')],cwd=tmp,env=env,text=True)
    info=json.loads(fixture.strip().splitlines()[-1])
    server=subprocess.Popen(['node',str(ROOT/'node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p','4111'],cwd=tmp,env=env)
    try:
        for _ in range(90):
            try:urlopen(BASE,timeout=2);break
            except:time.sleep(1)
        browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox','--disable-dev-shm-usage'])
        ctx=browser.new_context(viewport={'width':1440,'height':1000});page=ctx.new_page();page.set_default_timeout(90000)
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(BASE);page.get_by_role('button',name='Enter as Teacher',exact=True).click();page.wait_for_url(BASE+'/teacher')
        c=info['classroomId'];page.goto(BASE+'/teacher/lessons?c='+c)
        page.get_by_role('button',name='Preview saved draft',exact=True).click()
        page.screenshot(path=str(OUT/'lessons-desktop.png'),full_page=True)
        page.goto(BASE+'/display/lesson?c='+c);expect(page.get_by_text('PRIVATE-NOTES-DO-NOT-PROJECT')).to_have_count(0);expect(page.get_by_text('PRIVATE-GUIDANCE-DO-NOT-PROJECT')).to_have_count(0)
        assert 'PRIVATE-' not in page.content()
        page.screenshot(path=str(OUT/'projector-desktop.png'),full_page=True)
        page.goto(BASE+'/teacher/bell-work?c='+c);page.get_by_role('heading',name='Attendance reconciliation & daily recap').wait_for()
        page.screenshot(path=str(OUT/'bell-work-desktop.png'),full_page=True)
        page.set_viewport_size({'width':820,'height':1180});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        page.screenshot(path=str(OUT/'bell-work-ipad.png'),full_page=True)
        page.get_by_role('button',name='Finalize recap',exact=True).click();expect(page.get_by_role('button',name='Reopen recap',exact=True)).to_be_visible()
        page.get_by_role('button',name='Reopen recap',exact=True).click()
        page.locator('.seatgrid button:not([disabled])').first.click();expect(page.get_by_role('dialog')).to_be_visible()
        page.screenshot(path=str(OUT/'attendance-tools-ipad.png'),full_page=True);page.keyboard.press('Escape')
        student=browser.new_context(viewport={'width':820,'height':1180},has_touch=True);sp=student.new_page();sp.set_default_timeout(90000);sp.on('pageerror',lambda e:errors.append(str(e)))
        sp.goto(BASE);sp.locator('.ld-all summary').click();choose=sp.get_by_role('combobox',name='Demonstration crawler');value=choose.locator('option').filter(has_text=info['crawlerName']).first.get_attribute('value');choose.select_option(value);sp.locator('.ld-all').get_by_role('button',name='Enter',exact=True).click();sp.wait_for_url(BASE+'/crawler')
        panel=sp.get_by_role('region',name='Daily Bell Work')
        expect(panel).to_be_visible();panel.get_by_role('button',name='I’m here — still working',exact=True).click()
        expect(panel.get_by_text('Your private check-in was recorded.')).to_be_visible()
        panel.get_by_role('textbox',name='Your response').fill('Fictional demo answer: write a list of small steps.')
        panel.get_by_role('button',name='Submit Bell Work',exact=True).click();expect(panel.get_by_role('button',name='Save revision',exact=True)).to_be_visible()
        sp.screenshot(path=str(OUT/'crawler-bell-work-ipad.png'),full_page=True)
        assert sp.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
        response=sp.request.get(BASE+'/api/bell-work').json();assert 'PRIVATE-' not in json.dumps(response)
        assert response['session']['status']=='late'
        assert not errors,errors
        print('PASS: desktop/iPad, private projector allowlist, recap finalize/reopen, seating tools, student check-in and late submission; no page errors',flush=True)
        browser.close()
    finally:
        server.terminate();server.wait(timeout=30)
