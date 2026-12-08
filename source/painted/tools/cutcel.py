# cutcel.py src x y w h out.png  -> RGBA crop; background = near-white connected to the border (white paint inside stays)
import sys, numpy as np, cv2
from PIL import Image
src,x,y,w,h,out=sys.argv[1],*map(int,sys.argv[2:6]),sys.argv[6]
P=20; im=Image.open(src).convert('RGB').crop((x-P,y-P,x+w+P,y+h+P)); a=np.asarray(im).astype(float)
d=(255*3-a.sum(2))/3; sat=a.max(2)-a.min(2); ink=np.maximum(d,sat)
soft=np.clip((ink-5)/24,0,1)
low=(ink<14).astype(np.uint8)
n,lab=cv2.connectedComponents(low,connectivity=4)
border=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
bg=np.isin(lab,list(border))
# alpha: 1 inside, soft ramp only where the outside background meets the figure
near=cv2.dilate(bg.astype(np.uint8),np.ones((5,5),np.uint8))>0
al=np.where(bg,0,np.where(near,soft,1.0))
al=cv2.GaussianBlur(al.astype(np.float32),(0,0),0.6)
al=np.where(bg & (cv2.erode(bg.astype(np.uint8),np.ones((3,3),np.uint8))>0),0,al)
rgb=np.where(al[...,None]>0.05,(a-255*(1-al[...,None]))/np.maximum(al[...,None],0.05),a).clip(0,255)
Image.fromarray(np.dstack([rgb,al*255]).astype(np.uint8),'RGBA').save(out); print(out, im.size)
