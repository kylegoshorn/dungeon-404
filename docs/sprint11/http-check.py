"""Signed-in production HTTP smoke test, fictional isolated local DB, no browser needed."""
import os,json,re,html,tempfile,subprocess,time,http.cookiejar
from pathlib import Path
from urllib.request import urlopen,build_opener,HTTPCookieProcessor,Request
from urllib.parse import urlencode
class LocalTestCookiePolicy(http.cookiejar.DefaultCookiePolicy):
 def return_ok_secure(self,cookie,request):
  return request.host=='127.0.0.1:4112' or super().return_ok_secure(cookie,request)

ROOT=Path(__file__).resolve().parents[2];BASE='http://127.0.0.1:4112'
with tempfile.TemporaryDirectory() as tmp:
 for name in ['.next','public','db','node_modules','package.json']:(Path(tmp)/name).symlink_to(ROOT/name)
 env={k:os.environ[k] for k in ['PATH','HOME','TMPDIR'] if k in os.environ};env.update(AUTO_MIGRATE='false',DEMO_MODE='true',NODE_ENV='production')
 info=json.loads(subprocess.check_output(['node','--experimental-strip-types',str(ROOT/'docs/sprint11/fixture.ts')],cwd=tmp,env=env,text=True).strip().splitlines()[-1])
 server=subprocess.Popen(['node',str(ROOT/'node_modules/next/dist/bin/next'),'start','-H','127.0.0.1','-p','4112'],cwd=tmp,env=env)
 try:
  for _ in range(90):
   try:urlopen(BASE,timeout=2);break
   except:time.sleep(1)
  def post(opener,fields):
   boundary='s11-local-test-boundary'
   body=''.join('--'+boundary+'\r\nContent-Disposition: form-data; name="'+k+'"\r\n\r\n'+v+'\r\n' for k,v in fields.items())+'--'+boundary+'--\r\n'
   return opener.open(Request(BASE,data=body.encode(),headers={'Origin':BASE,'Content-Type':'multipart/form-data; boundary='+boundary}))
  def login(button):
   opener=build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar(policy=LocalTestCookiePolicy())));page=opener.open(BASE).read().decode()
   forms=re.findall(r'<form\b[^>]*>(.*?)</form>',page,re.S);form=next(f for f in forms if button in re.sub(r'<!--.*?-->','',html.unescape(f)))
   fields={}
   for inp in re.findall(r'<input\b[^>]*>',form):
    attrs=dict(re.findall(r'([\w$-]+)="([^"]*)"',inp));
    if 'name' in attrs:fields[html.unescape(attrs['name'])]=html.unescape(attrs.get('value',''))
   post(opener,fields).read();return opener
  teacher=login('Enter as Teacher');c=info['classroomId']
  for path in ['/teacher','/teacher/lessons?c='+c,'/teacher/bell-work?c='+c,'/display/lesson?c='+c]:
   r=teacher.open(BASE+path);body=r.read().decode();assert r.status==200 and 'Internal Server Error' not in body and r.url==BASE+path,path
   if path.startswith('/display/lesson'):assert 'PRIVATE-' not in body
  # Featured crawler fixture may not be on a card; its stable ID is taken from the demonstration select.
  student=build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar(policy=LocalTestCookiePolicy())));page=student.open(BASE).read().decode()
  form=next(f for f in re.findall(r'<form\b[^>]*>(.*?)</form>',page,re.S) if 'Demonstration crawler' in f)
  fields={}
  for inp in re.findall(r'<input\b[^>]*>',form):
   attrs=dict(re.findall(r'([\w$-]+)="([^"]*)"',inp))
   if 'name' in attrs:fields[html.unescape(attrs['name'])]=html.unescape(attrs.get('value',''))
  fields['userId']=next(html.unescape(v) for v,label in re.findall(r'<option value="([^"]+)">(.*?)</option>',form,re.S) if info['crawlerName'] in html.unescape(label))
  post(student,fields).read()
  data=json.loads(student.open(BASE+'/api/bell-work').read());assert data['session']['id']==info['sessionId'];assert 'PRIVATE-' not in json.dumps(data)
  print('PASS: authorized teacher pages, public projector privacy, student own Bell Work API; fictional isolated production server',flush=True)
 finally:server.terminate();server.wait(timeout=30)
