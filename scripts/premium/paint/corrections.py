"""Finishing of collectibles made from a 3D model: python corrections.py <cap2|flag|scarf|goldstar|badge|laptop|mug> <version>. Reads cor/<name>.design.png (model) and cor/<name>-<version>.out.png (painting), writes the cut-out and a comparison sheet."""
import sys, os, importlib.util; import numpy as np, cv2
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); sp=importlib.util.spec_from_file_location('objcut',os.path.join(HERE,'object.py')); O=importlib.util.module_from_spec(sp); sp.loader.exec_module(O)
NAME={'cap':'item-the-thinking-cap','cap2':'item-the-thinking-cap','flag':'item-flag-of-floor-nine','scarf':'item-scarf-of-infinite-length','goldstar':'item-star-of-gold-sticker','badge':'item-official-redundancy-badge','laptop':'item-laptop-of-zero-updates','mug':'item-coffee-mug-of-absolutely-no-coffee','lanyard':'item-the-golden-lanyard','pencil':'item-legendary-pencil-of-finding','toaster':'item-toaster-of-prophecy','propcrown':'item-propeller-crown-of-ascension','mahogany':'frame-executive-mahogany','lights':'frame-game-show-lights','monocle':'item-monocle-of-sudden-sophistication','envelope':'item-envelope-of-good-news','visitor':'item-lanyard-of-visitor-access','rubberband':'item-rubber-band-of-elastic-deadlines'}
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
q=d[...,3].copy()
if w=='cap2':  # a gap in the model between the band and the brim: closed with the dark velvet around it
    n,lab,st,ce=cv2.connectedComponentsWithStats((q<250).astype('uint8'))
    for k in range(1,n):
        x,y,ww,hh,ar=st[k]
        if y>740 and ar<4000 and x>300 and x+ww<760: h=cv2.dilate((lab==k).astype('uint8'),np.ones((5,5),'uint8')); rgb=cv2.inpaint(rgb.clip(0,255).astype('uint8'),h,5,cv2.INPAINT_TELEA).astype(float); q[h>0]=255; print('gap closed',x,y,ww,hh,ar)
if w=='cap2':  # the painted velvet ends a little inside the model's edge in places: take that rim away, then a soft warm light around the bulb and a few sparks
    far=np.sqrt((((p-np.median(p[:60].reshape(-1,3),axis=0))*np.array([1,1.15,1]))**2).sum(2)); near=cv2.distanceTransform((q>128).astype('uint8'),cv2.DIST_L2,5); rim=(near<9)&(far<30)&(q>0); lab=cv2.connectedComponentsWithStats(rim.astype('uint8'))[1]; edge=np.isin(lab,np.unique(lab[(near<2)&rim]))&rim; q=q*(1-cv2.GaussianBlur(cv2.morphologyEx(edge.astype('uint8'),cv2.MORPH_OPEN,np.ones((2,2),'uint8')).astype('float32'),(0,0),.8))
    cloth=cv2.GaussianBlur(np.clip((rgb[...,2]-rgb[...,0]-6)/22,0,1).astype('float32'),(0,0),.8)[...,None]*(1-np.clip((rgb.min(2)-120)/60,0,1))[...,None]; rgb=rgb*(1-cloth)+rgb*np.array([.66,.86,.93])*cloth   # from violet to midnight blue
    yy,xx=np.mgrid[0:1024,0:1024]; r=np.hypot(xx-817,yy-478); g=.44*np.exp(-(r/98)**2)+.10*np.exp(-(r/170)**2); g=np.where(g<.012,0,g-.012); rs=np.random.default_rng(7)
    for k in range(13):
        t=rs.uniform(0,2*np.pi); u=rs.uniform(90,190); x,y=817+u*np.cos(t),478+u*np.sin(t); z=rs.uniform(1.6,3.4); rr=np.hypot(xx-x,yy-y); g=np.maximum(g,.95*np.exp(-(rr/z)**2)); g=np.maximum(g,.35*np.exp(-(rr/(z*3.2))**2))
    aq=q/255; A=aq+g*(1-aq); warm=np.array([255,204,112.]); rgb=(rgb*aq[...,None]+warm*(g*(1-aq))[...,None])/np.maximum(A,1e-4)[...,None]; q=A*255
def showlights(c):  # a purer red than the render gives (the lacquer mirrors grey light), then warm light around every bulb, as on today's frame
    red=cv2.GaussianBlur((np.clip((c[...,2]*1.45-c[...,1])/14,0,1)*np.clip((c[...,0]-c[...,1]*1.35)/18,0,1)).astype('float32'),(0,0),1.)[...,None]; l=np.clip(c[...,0:1]/255,0,1); pure=np.concatenate([np.interp(l,[0,.3,.55,.8,1],v) for v in ([0,98,176,226,250],[0,8,20,46,120],[0,10,24,40,100])],2); c=c*(1-red*.88)+pure*red*.88
    h=c.shape[0]/1024; b_=np.clip((c[...,1]-165)/50,0,1).astype('float32')*np.clip((c[...,0]-225)/20,0,1).astype('float32'); b_=cv2.morphologyEx(b_,cv2.MORPH_OPEN,np.ones((int(15*h),int(15*h)),'uint8')); gl=np.clip(cv2.GaussianBlur(b_,(0,0),13*h)*1.7+cv2.GaussianBlur(b_,(0,0),34*h)*1.2,0,.9)[...,None]*(1-b_[...,None]); return 255-(255-c)*(1-gl*np.array([.85,.56,.12]))
CRISP={'laptop':.5,'mug':.3,'lanyard':.4,'pencil':.3,'toaster':.35,'propcrown':.35,'mahogany':.4,'lights':.4,'monocle':.35,'envelope':.3,'visitor':.5,'rubberband':.3}   # how much of the clean model stays in the painting
if w in CRISP: rgb=rgb*(1-CRISP[w])+d[...,:3]*CRISP[w]
if w=='laptop': gl=cv2.GaussianBlur(np.clip((rgb[...,1]-rgb[...,0]-70)/60,0,1).astype('float32')*(np.mgrid[0:1024,0:1024][0]<560),(0,0),13)[...,None]*.42; rgb=255-(255-rgb)*(1-gl*np.array([.18,1,.45]))   # a calm glow around the check mark
if w=='lights': rgb=showlights(rgb)
def golden(c,k,lift):  # dark brown reflections become bright gold, the highlights stay
    l=np.clip((c@np.array([.3,.59,.11]))/255,0,1)**lift; g=np.dstack([np.interp(l,[0,.25,.5,.75,1],v) for v in ([104,186,234,253,255],[50,116,178,220,250],[10,28,62,120,214])]); return c*(1-k)+g*k
if w=='goldstar': rgb=golden(rgb,.64,.90)
if w=='pencil':   # honey-gold lacquer with more depth, and the tip that glows as on today's picture
    r,g,b=[cv2.GaussianBlur(rgb[...,i].astype('float32'),(0,0),1.5) for i in range(3)]; yy,xx=np.mgrid[0:1024,0:1024]; along=(xx-yy+1024)/2048.   # 0 at the tip, 1 at the eraser
    k=np.clip((g-b*1.05)/22,0,1)*np.clip((r-g)/14,0,1)*np.clip((.80-along)/.05,0,1)*np.clip((along-.298-.010*np.cos((xx+yy-900)/38.))/.006,0,1); k=cv2.GaussianBlur(k.astype('float32'),(0,0),1.)[...,None]
    l=np.clip((rgb@np.array([.3,.59,.11]))/255,0,1)[...,None]; l=np.clip((l-.52)*1.35+.47,0,1); honey=np.concatenate([np.interp(l,[0,.25,.5,.75,1],v) for v in ([70,158,226,252,255],[26,82,146,204,250],[6,14,26,84,206])],2); rgb=rgb*(1-k*.80)+honey*k*.80
    wood=np.clip((.302-along)/.01,0,1)*np.clip((along-.196)/.01,0,1)*(b<150); wood=cv2.GaussianBlur(wood.astype('float32'),(0,0),1.)[...,None]; rgb=rgb*(1-wood)+np.clip(rgb*np.array([1.03,1.12,1.42])+np.array([4,8,14]),0,255)*wood
    lab=cv2.connectedComponentsWithStats((q>200).astype('uint8')); big=lab[1]==1+int(np.argmax(lab[2][1:,4])); P_=np.argwhere(big); ty,tx=[float(v) for v in P_[np.argmin(P_[:,1]-P_[:,0])]]; rr=np.hypot(xx-tx,yy-ty); inside=np.exp(-(rr/120)**2)[...,None]*.55; rgb=255-(255-rgb)*(1-inside*np.array([.9,.62,.18])); G=.62*np.exp(-(rr/46)**2)+.22*np.exp(-(rr/82)**2); G=np.where(G<.014,0,G-.014)
    for (x0,y0,c1x,c1y,x1,y1,wd) in ((-16,-52,-64,-120,-6,-205,5.5),(34,-128,58,-176,66,-228,4.),(52,16,120,58,214,-8,5.5),(120,40,170,60,262,20,3.6)):   # four sparks that fly off the tip
        for i in range(90): t=i/89.; bx=(1-t)**2*x0+2*t*(1-t)*c1x+t*t*x1; by=(1-t)**2*y0+2*t*(1-t)*c1y+t*t*y1; e=wd*np.sin(np.pi*min(1,t*.92+.06))**.8; x_,y_=int(tx+bx),int(ty+by); x2,y2=max(0,x_-24),max(0,y_-24); sub=np.hypot(xx[y2:y_+24,x2:x_+24]-tx-bx,yy[y2:y_+24,x2:x_+24]-ty-by); G[y2:y_+24,x2:x_+24]=np.maximum(G[y2:y_+24,x2:x_+24],.95*np.clip(e*.62-sub+.8,0,1)); G[y2:y_+24,x2:x_+24]=np.maximum(G[y2:y_+24,x2:x_+24],.40*np.exp(-(sub/(e*1.9+.1))**2))
    aq=q/255; A_=aq+G*(1-aq); warm=np.array([255,206,104.]); rgb=(rgb*aq[...,None]+warm*(G*(1-aq))[...,None])/np.maximum(A_,1e-4)[...,None]; q=A_*255
if w=='propcrown':   # only what the violet rim light turned pink goes back to gold; a thin violet edge on the far right stays
    r,g,b=[cv2.GaussianBlur(rgb[...,i].astype('float32'),(0,0),1.5) for i in range(3)]; k=np.clip((b-g*.60)/26,0,1)*np.clip((r-40)/40,0,1); k=cv2.GaussianBlur(k.astype('float32'),(0,0),1.5)[...,None]; rgb=golden(rgb,k*.80,.96)
if w in('lanyard','mahogany'):   # the violet rim light turned gold into pink in places; the violet inlay, the gems and the wood stay
    r,g,b=[cv2.GaussianBlur(rgb[...,i].astype('float32'),(0,0),1.2) for i in range(3)]; k=np.clip((g-b*(.98 if w=='lanyard' else 1.04))/26,0,1)*np.clip((r-g)/12,0,1)*np.clip((r-(118 if w=='lanyard' else 188))/40,0,1); k=cv2.GaussianBlur(k,(0,0),1.)[...,None]; rgb=golden(rgb,k*(.62 if w=='lanyard' else .5),.92)
if w=='badge':
    red=((rgb[...,1]<rgb[...,2]*1.35+14)&(rgb[...,0]>rgb[...,1]*1.5)).astype('uint8'); red=cv2.morphologyEx(cv2.morphologyEx(red,cv2.MORPH_OPEN,np.ones((5,5),'uint8')),cv2.MORPH_CLOSE,np.ones((5,5),'uint8')); red[:112]=red[912:]=0; red[:,:112]=red[:,912:]=0; n_,l_,s_,_=cv2.connectedComponentsWithStats(red); red=np.isin(l_,[k for k in range(1,n_) if s_[k][4]>900]).astype('uint8'); red=cv2.GaussianBlur(red.astype('float32'),(0,0),1.2)[...,None]; rgb=rgb*red+golden(rgb,.62,.98)*(1-red)
if w in('goldstar','badge'):  # the steep outer edge of the metal rim renders with specks: three pixels less, and a soft edge
    q=cv2.GaussianBlur(cv2.erode(cv2.morphologyEx(q.astype('float32'),cv2.MORPH_OPEN,np.ones((5,5),'uint8')),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7))),(0,0),1.0)
    band=((q>0)&(cv2.erode((q>200).astype('uint8'),np.ones((9,9),'uint8'))==0)).astype('float32'); med=cv2.medianBlur(rgb.clip(0,255).astype('uint8'),7).astype(float); band=cv2.GaussianBlur(band,(0,0),1.5)[...,None]; rgb=rgb*(1-band)+med*band
if w in('mahogany','lights'):   # the opening is exactly that of today's frame, so that every portrait still sits in it
    old=np.asarray(Image.open(R+f'public/art/crawl/{NAME[w]}.webp').convert('RGBA'),float); H=old.shape[0]; small=cv2.resize(np.dstack([rgb*(q/255)[...,None],q]).astype('float32'),(H,H),interpolation=cv2.INTER_AREA); al=small[...,3]/255; c=np.where(al[...,None]>.02,small[...,:3]/np.maximum(al,.02)[...,None],0)
    hole=(al<.6).astype('uint8'); c=cv2.inpaint(c.clip(0,255).astype('uint8'),hole*(old[...,3]>0).astype('uint8'),5,cv2.INPAINT_TELEA).astype(float); print('filled',int((hole*(old[...,3]>0)).sum()),'of',int((old[...,3]>0).sum())); yy,xx=np.mgrid[0:H,0:H]/H; mid=(np.abs(xx-.5)<.40)&(np.abs(yy-.5)<.40); A=np.where(mid,old[...,3],np.minimum(al*255,np.maximum(old[...,3],0)) if w=='lights' else al*255); im=Image.fromarray(np.dstack([c,A]).clip(0,255).round().astype('uint8'))
else: im=O.frame(np.dstack([rgb,q]),768); 
im.save(f'cor/{w}-{v}.cut.png'); im=im.resize((768,768),Image.LANCZOS)
old=Image.open(R+f'art-production/proposals/{NAME[w]}.webp' if os.path.exists(R+f'art-production/proposals/{NAME[w]}.webp') else R+f'public/art/crawl/{NAME[w]}.webp').convert('RGBA').resize((768,768),Image.LANCZOS); now=Image.open(R+f'public/art/crawl/{NAME[w]}.webp').convert('RGBA').resize((768,768),Image.LANCZOS)
S=Image.new('RGB',(4*768+30,768+150),(30,24,46))
for i,(q,c) in enumerate(((now,(43,37,64)),(old,(43,37,64)),(im,(43,37,64)),(im,(233,228,218)))):
    b=Image.new('RGBA',(768,768),(*c,255)); b.alpha_composite(q); S.paste(b.convert('RGB'),(i*778,0)); S.paste(b.convert('RGB').resize((128,128),Image.LANCZOS),(i*778+10,780)); S.paste(b.convert('RGB').resize((64,64),Image.LANCZOS),(i*778+160,780))
S.save(f'z_{w}.png'); print(w,v,'ready')
