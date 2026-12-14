import os,subprocess,time,json
from pathlib import Path
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
root=Path('/workspace/scratch/e9d015fa7598/dungeon-404-automation')
out=root/'docs/sprint10';out.mkdir(exist_ok=True,parents=True)
env={k:os.environ[k] for k in ('PATH','HOME','TMPDIR') if k in os.environ};env.update(AUTO_MIGRATE='false',DEMO_MODE='true',NODE_ENV='development')
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path='/tmp/chromium',args=['--no-sandbox'])
 for label,cwd,port in [('before',Path('/tmp/d404-sprint10-before'),4101),('after',root,4102)]:
  log=open('/tmp/sprint10-'+label+'-server.log','w')
  server=subprocess.Popen(['node',str(root/'node_modules/next/dist/bin/next'),'dev','--webpack','-H','127.0.0.1','-p',str(port)],cwd=cwd,env=env,stdout=log,stderr=log)
  try:
   base='http://127.0.0.1:'+str(port)
   for _ in range(90):
    try:urlopen(base,timeout=2);break
    except:time.sleep(1)
   ctx=browser.new_context(viewport={'width':1440,'height':1000});page=ctx.new_page();page.set_default_timeout(120000)
   errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base);page.get_by_role('button',name='Enter as Teacher').click();page.wait_for_url(base+'/teacher');page.wait_for_timeout(1000)
   for size,w,h in [('desktop',1440,1000),('ipad',820,1180)]:
    page.set_viewport_size({'width':w,'height':h});page.screenshot(path=str(out/f'{label}-{size}.png'),full_page=True)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),label+' overflow'
   if label=='after':
    page.set_viewport_size({'width':1440,'height':1000})
    select=page.get_by_role('combobox',name='Classroom',exact=True);value=select.locator('option').last.get_attribute('value');select.select_option(value);page.wait_for_url('**/*c='+value);page.reload();assert select.input_value()==value
    page.get_by_role('button',name='Enable quiet mode',exact=True).click();page.get_by_role('button',name='End quiet mode',exact=True).wait_for();page.get_by_role('button',name='End quiet mode',exact=True).click()
    page.goto(base+'/teacher/season-control?c='+value);page.screenshot(path=str(out/'automation-desktop.png'),full_page=True)
    page.goto(base+'/teacher/seating?c='+value);page.get_by_role('button',name='Seat action: quick XP').click();page.locator('button.seat:not(.empty)').first.click();page.get_by_role('dialog').wait_for();page.screenshot(path=str(out/'seating-actions.png'),full_page=True)
   print(label,'screens and checks complete',errors,flush=True)
   assert not errors,errors
   ctx.close()
  finally:server.terminate();server.wait(timeout=20);log.close()
 browser.close()
