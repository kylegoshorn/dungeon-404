"""Finishing of the large seasonal pictures: python season.py <season item id> …  Run it in the folder that holds sea/<id>.in.png (the design, enlarged) and sea/<id>.out.png (the painting).
Writes delivered/<id>.png (1024 px, transparent) and z.png (small design | new on dark | new on light). Shape and outline come from the approved design, the surface from the painting."""
import sys, importlib.util, os; import numpy as np, cv2
from PIL import Image, ImageDraw
HERE=os.path.dirname(os.path.abspath(__file__)); sp=importlib.util.spec_from_file_location('objcut',os.path.join(HERE,'object.py')); O=importlib.util.module_from_spec(sp); sp.loader.exec_module(O); A=os.path.join(HERE,'..','..','..','public','art','crawl','')
# places where the painter broke a detail: there the small design's own drawing comes back (pixels of the 1024 painting: center, radii)
BACK={'season-comp-star-jelly':[(520,466,176,44),(502,402,48,28)],
 'season-constellation-frame':[(920,690,16,18)],
 'season-halo-of-orbits':[(761,285,46,46),(664,386,56,34),(812,455,34,46)],'season-nebula-wings':[(645,676,46,54),(700,742,40,42),(182,258,20,20),(182,392,20,20)],
 'season-wings-ember':[(446,508,56,76),(570,508,56,76)],'season-first-gear':[(376,256,72,58),(300,390,30,26)],
 'season-snowflake-mantle':[(350,350,92,62),(672,350,92,62)],'season-frost-scanner':[(448,445,38,30),(455,300,118,118),(712,318,84,72)],'season-heart-of-the-glacier':[(515,480,150,235),(655,400,80,110)],'season-frame-hexagon-shield':[(530,118,70,44)],
 'season-signal-prism':[(435,455,46,52),(690,385,96,78)],'season-hologram-projector':[(705,780,76,66),(785,715,46,66),(340,775,78,66),(595,860,26,26),(420,892,28,28)],
 'season-comp-cinder-drake':[(872,650,92,78),(452,466,52,42),(137,452,38,34),(598,750,44,44),(565,645,64,44)],'season-astrolabe-key':[(688,308,255,255,.6)],
 'season-wings-cable-loom':[(350,520,54,78),(676,520,54,78),(272,432,42,34),(752,432,34,32),(395,640,48,38),(628,640,48,38),(682,612,34,24),(340,612,34,24)],'season-last-backup':[(845,278,44,50),(780,480,48,170),(262,250,62,66),(205,420,44,190),(446,475,82,86),(692,272,32,32),(690,885,34,34),(787,322,24,24)],'season-comp-crystal-owl':[(300,765,72,62),(368,848,120,56),(552,872,104,66)],'season-comp-pixel-fox':[(222,420,48,52),(372,425,78,50),(787,168,24,24)],'season-dragonsmith-helm':[(505,712,46,66),(737,565,72,92)],'season-comp-rust-hound':[(490,172,42,56),(428,428,92,50),(702,622,52,80)],'season-rackmount-helm':[(790,770,72,105)]}
HALO={'season-icicle-crown':(196,224,244)}
# pieces with a drawn outline that the painter lost: shape and outline come from the approved design, the surface inside from the painting (width of the kept line in pixels, usually 6; 0: the painting decides its own edge)
SPECKS={'season-first-gear':[(127,494,17)],'season-heart-of-the-glacier':[(340,195,17),(685,198,15),(296,236,14),(316,237,16)]}   # crumbs in the design's own mist: filled from their surroundings
RIM={'season-astrolabe-key':7,'season-wings-cable-loom':7,'season-last-backup':8}
def whole(a,size=1024,fill=.93):
    """like O.frame, but nothing is cut at the edge of the glow"""
    ys,xs=np.where(a[...,3]>10); x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1; f=min(size*fill/max(y1-y0,x1-x0),1.25); P=np.dstack([a[...,:3]*a[...,3:]/255,a[...,3]]).astype('float32'); M=np.array([[f,0,size/2-f*(x0+x1)/2],[0,f,size/2-f*(y0+y1)/2]],'float32')
    if f<1: P=cv2.GaussianBlur(P,(0,0),.35/f)
    out=cv2.warpAffine(P,M,(size,size),flags=cv2.INTER_CUBIC,borderValue=(0,0,0,0)).clip(0,255); al=np.where(out[...,3:]<1.2,0,out[...,3:]); return Image.fromarray(np.dstack([np.where(al>0,(out[...,:3]*255/np.maximum(al,1e-3)).clip(0,255),0),al]).round().astype('uint8'))
def rim(D,src,p,w):
    old,fit=O.place(D,src); z=fit[1]; o=(1024-z)//2; q=np.zeros((1024,1024,4),'float32'); d=np.asarray(D,'float32').copy(); d[...,:3]*=d[...,3:]/255; q[o:o+z,o:o+z]=cv2.resize(d,(z,z),interpolation=cv2.INTER_LANCZOS4).clip(0,255)
    if i in SPECKS:
        k=np.zeros((1024,1024),'uint8'); [cv2.circle(k,(a,b),c,255,-1) for a,b,c in SPECKS[i]]; q=np.dstack([cv2.inpaint(q[...,c].round().astype('uint8'),k,9,cv2.INPAINT_TELEA) for c in range(4)]).astype('float32')
    al=np.minimum(q[...,3:],255); full=al.copy(); y,x=np.mgrid[0:1024,0:1024]; t=al[...,0]>1.5; Y,X=((v[0],v[-1]) for v in (np.where(t.any(1))[0],np.where(t.any(0))[0])); e=np.clip(np.minimum.reduce([x-X[0],X[1]-x,y-Y[0],Y[1]-y])/(z*.055),0,1); e=e*e*(3-2*e); solid=np.clip((al[...,0]-90)/80,0,1); al=np.where(al<90,np.maximum(al-5,0)*90/85,al)*(solid+(1-solid)*e)[...,None]   # the glow of the small designs ends in a faint box: let it fade out
    own=np.where(full>2,(q[...,:3]*255/np.maximum(full,2)).clip(0,255),0); far=cv2.distanceTransform((al[...,0]>215).astype('uint8'),cv2.DIST_L2,5); m=np.clip((far-w)/8,0,1)[...,None]; m=m*m*(3-2*m)
    P=np.asarray(p,'float32'); t=np.maximum(al,200)/255; P=((P-(1-t)*np.median(np.asarray(src,'float32')[:14].reshape(-1,3),axis=0))/t).clip(0,255); body=(al>215).astype('float32'); g=lambda x: cv2.GaussianBlur(x,(0,0),14); lum=lambda x: (x@np.array([.3,.59,.11],'float32'))[...,None]*body; n=np.maximum(g(body[...,0]),.02); own=own+((g(lum(P)[...,0])-g(lum(own)[...,0]))/n)[...,None].clip(-22,22)*body*.6
    return np.dstack([(P*m+own*(1-m)).clip(0,255),al])
ids=sys.argv[1:]; S=Image.new('RGB',(3*800,len(ids)*820),(30,24,46)); d=ImageDraw.Draw(S)
for n,i in enumerate(ids):
    D=Image.open(A+i+'.webp').convert('RGBA'); p=Image.open(f'sea/{i}.out.png').convert('RGB'); src=Image.open(f'sea/{i}.in.png').convert('RGB').resize(p.size,Image.LANCZOS)
    for cx,cy,rx,ry,*hole in BACK.get(i,()):
        yy,xx=np.mgrid[0:1024,0:1024]; h=np.hypot((xx-cx)/rx,(yy-cy)/ry); m=(np.clip((1.15-h)/.3,0,1)*(np.clip((h-hole[0])/.06,0,1) if hole else 1))[...,None]; a,b=(np.asarray(q,float) for q in (p,src))
        lo=lambda q: cv2.GaussianBlur(q @ np.array([.3,.59,.11]),(0,0),26)[...,None]; b=b+(lo(a)-lo(b))*.8; p=Image.fromarray((a*(1-m)+b*m).clip(0,255).round().astype('uint8'))   # drawing of the design, light of the painting
    if 'frame' in i:
        a=rim(D,src,p,RIM.get(i,6)); z=O.place(D,src)[1][1]; o=(1024-z)//2; a=a[o:o+z,o:o+z]; P=cv2.resize(np.dstack([a[...,:3]*a[...,3:]/255,a[...,3]]).astype('float32'),(1024,1024),interpolation=cv2.INTER_CUBIC).clip(0,255); al=P[...,3:]   # a frame keeps its place on the canvas, so it fits around the portrait like the design
        new=Image.fromarray(np.dstack([np.where(al>0,(P[...,:3]*255/np.maximum(al,1e-3)).clip(0,255),0),al]).round().astype('uint8'))
    elif RIM.get(i,6): new=whole(rim(D,src,p,RIM.get(i,6)))
    else: old,fit=O.place(D,src if src.size==(1024,1024) else src.resize((1024,1024))); new=O.frame(O.cut(p,old),1024)
    if i in HALO and RIM.get(i,6)==0:   # loose specks in the glow of the design: outside the body only an even, soft glow stays
        px=np.asarray(new).copy(); al=px[...,3]; k=lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1)); body=cv2.morphologyEx((al>150).astype('uint8'),cv2.MORPH_OPEN,k(5)); far=cv2.GaussianBlur((cv2.dilate(body,k(5))==0).astype('float32'),(0,0),2)
        soft=cv2.GaussianBlur(cv2.medianBlur(np.where(body>0,0,al).astype('uint8'),41),(0,0),6).astype(float); px[...,:3]=(px[...,:3]*(1-far[...,None])+np.array(HALO[i])*far[...,None]).round(); px[...,3]=(al*(1-far)+np.minimum(soft,60)*far).round(); new=Image.fromarray(px)
    new.save(f'delivered/{i}.png'); a=np.asarray(new)[...,3]; print(i,new.size,'touches edge' if max(a[0].max(),a[-1].max(),a[:,0].max(),a[:,-1].max())>8 else 'clear of the edge')
    for k,(q,col) in enumerate(((D,(43,37,64)),(new,(43,37,64)),(new,(233,228,218)))):
        b=Image.new('RGBA',(790,790),(*col,255)); b.alpha_composite(q.resize((790,790),Image.LANCZOS)); S.paste(b.convert('RGB'),(k*800,n*820))
    d.text((6,n*820+796),i,fill='white')
S.save('z.png')
