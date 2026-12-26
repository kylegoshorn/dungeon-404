"""Finishing of the corrected collectibles: python corrections.py <cap|flag|scarf> <version>. Reads cor/<name>.design.png (3D model) and cor/<name>-<version>.out.png (painting), writes the cut-out and a comparison sheet."""
import sys, os, importlib.util; import numpy as np, cv2
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); sp=importlib.util.spec_from_file_location('objcut',os.path.join(HERE,'object.py')); O=importlib.util.module_from_spec(sp); sp.loader.exec_module(O)
NAME={'cap':'item-the-thinking-cap','flag':'item-flag-of-floor-nine','scarf':'item-scarf-of-infinite-length'}
w,v=sys.argv[1:3]; R=os.path.join(HERE,'..','..','..','')
d=np.asarray(Image.open(f'cor/{w}.design.png').convert('RGBA'),float); p=np.asarray(Image.open(f'cor/{w}-{v}.out.png').convert('RGB'),float); a=d[...,3:]/255; bg=np.array([43,37,64.])
if w=='flag':  # the two small corner ornaments could be read as a letter: cloth from right beside them instead
    for pts,(sx,sy) in (([(268,296),(316,294),(316,346),(288,346),(267,312)],(58,34)),([(341,609),(362,609),(400,634),(400,662),(352,667),(341,640)],(6,-66))):
        g=np.zeros((1024,1024),'float32'); cv2.fillPoly(g,[np.array(pts,'int32')],1.); gold=cv2.dilate(((p[...,0]-p[...,2])>-10).astype('uint8'),np.ones((7,7),'uint8')).astype('float32'); g=cv2.GaussianBlur(np.minimum(g,gold),(0,0),1.4)[...,None]
        bad=np.clip(gold[...,None]*3,0,1); lo=lambda q:cv2.GaussianBlur(q.astype('float32'),(0,0),8); wide=lambda q:cv2.GaussianBlur(q.astype('float32'),(0,0),20); base=wide(p*(1-bad))/np.maximum(wide(np.repeat(1-bad,3,2)),1e-4); src=np.roll(p,(-sy,-sx),(0,1)); p=p*(1-g)+(base+np.clip(src-lo(src),-1.6,1.6))*g
if w=='flag':  # the render ended a few pixels too early: complete the round knob at the lower end of the pole
    cx,cy,r=345.,950.,21.; yy,xx=np.mgrid[0:1024,0:1024]; c=np.clip(r-np.hypot(xx-cx,yy-cy)+.5,0,1); new=(yy>=954); src=np.clip(954-(yy-954)*.8,0,1023).astype(int); xs=np.clip(cx+(xx-cx)*1.15,0,1023).astype(int); fill=p[src,xs]*(1-.045*np.clip(yy-954,0,18))[...,None]; m=((new)&(np.abs(xx-cx)<30)&(yy<975))
    p=np.where((m&(c>0))[...,None],fill*c[...,None]+bg*(1-c[...,None]),np.where(m[...,None],bg,p)); al=np.where(m,c*255,d[...,3]); d=np.dstack([np.where(m[...,None],fill,d[...,:3]),al]); a=d[...,3:]/255
rgb=np.where(a>.06,(p-(1-a)*bg)/np.maximum(a,.06),d[...,:3]).clip(0,255); solid=np.clip((a-.75)/.2,0,1); rgb=rgb*solid+d[...,:3]*(1-solid)
im=O.frame(np.dstack([rgb,d[...,3]]),768); im.save(f'cor/{w}-{v}.cut.png')
old=Image.open(R+f'art-production/proposals/{NAME[w]}.webp').convert('RGBA').resize((768,768),Image.LANCZOS); now=Image.open(R+f'public/art/crawl/{NAME[w]}.webp').convert('RGBA').resize((768,768),Image.LANCZOS)
S=Image.new('RGB',(4*768+30,768+150),(30,24,46))
for i,(q,c) in enumerate(((now,(43,37,64)),(old,(43,37,64)),(im,(43,37,64)),(im,(233,228,218)))):
    b=Image.new('RGBA',(768,768),(*c,255)); b.alpha_composite(q); S.paste(b.convert('RGB'),(i*778,0)); S.paste(b.convert('RGB').resize((128,128),Image.LANCZOS),(i*778+10,780)); S.paste(b.convert('RGB').resize((64,64),Image.LANCZOS),(i*778+160,780))
S.save(f'z_{w}.png'); print(w,v,'ready')
