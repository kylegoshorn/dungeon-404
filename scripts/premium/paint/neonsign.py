"""Wide neon street: the sign with letters becomes a sign with light tubes only."""
import numpy as np, cv2; from PIL import Image
im=np.asarray(Image.open('wide/season-neon-awakening.first.png')).astype(np.float32); H,W=im.shape[:2]; q=np.float32([[1049,213],[1239,120],[1239,240],[1056,312]]); K=4; w,h=800,440
P=np.zeros((h,w,3),np.float32); yy,xx=np.mgrid[0:h,0:w]; g=np.exp(-((yy-h*.55)/(h*.42))**2)[...,None]; P[:]=np.float32([70,20,92])*(1-g)+np.float32([150,34,150])*g
T=np.zeros((h,w,3),np.float32); X=np.arange(70,731)
def tube(pts,c,t=13): cv2.polylines(T,[np.int32(pts)],False,c,t,cv2.LINE_AA)
tube(np.stack([X,.36*h+34*np.sin((X-70)/660*4*np.pi)],1),(255,140,240)); tube(np.stack([X,.68*h+34*np.sin((X-70)/660*4*np.pi+np.pi)],1),(110,235,255))
for cx in (235,400,565): cv2.circle(T,(cx,int(h*.52)),30,(255,214,150),11,cv2.LINE_AA)
glow=cv2.GaussianBlur(T,(0,0),26)*1.5+cv2.GaussianBlur(T,(0,0),9)*.5; core=cv2.GaussianBlur(T,(0,0),1.6); m=(core.max(2,keepdims=True)/255); P=np.clip(P+glow*.8,0,255)*(1-m*.9)+np.clip(core*1.05+40*m,0,255)*m*.95
M=cv2.getPerspectiveTransform(np.float32([[0,0],[w,0],[w,h],[0,h]]),q*K); big=cv2.warpPerspective(P,M,(W*K,H*K),flags=cv2.INTER_AREA); a=cv2.warpPerspective(np.ones((h,w),np.float32),M,(W*K,H*K)); big=cv2.resize(big,(W,H),interpolation=cv2.INTER_AREA); a=cv2.GaussianBlur(cv2.resize(a,(W,H),interpolation=cv2.INTER_AREA),(0,0),.8)[...,None]
o=im*(1-a)+big*a; Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save('wide/sign.in.png'); mk=np.zeros((H,W),np.uint8); cv2.fillConvexPoly(mk,np.int32(q+np.float32([[-14,-14],[14,-14],[14,14],[-14,14]])),255); Image.fromarray(cv2.GaussianBlur(mk,(0,0),4)).save('wide/sign.mask.png')
