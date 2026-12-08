import json, os, numpy as np
from PIL import Image, ImageDraw
G=os.path.join(os.path.dirname(os.path.abspath(__file__)), '../rigs/gen')
fix={}; tiles=[]
for ch in ['rama','sita']:
  m=json.load(open(f'{G}/{ch}/manifest.json')); fix[ch]={}
  for k,c in m['cels'].items():
    F=c.get('face') or {}
    if not F.get('eyes'): continue
    im=Image.open(f'/tmp/rest/{ch}-{k}.png').convert('RGBA'); A=np.array(im)[...,3]
    eyes=[list(e) for e in F['eyes']]; mo=list(F['mouth'])
    if F.get('profile'):
      d=1 if c.get('facing')!='left' else -1
      u=np.hypot(mo[0]-eyes[0][0],mo[1]-eyes[0][1])*1.06
      def edge(x,y):
        x=int(round(x)); y=int(round(y))
        # walk back into the head if the mark is outside, then forward to the edge
        while 0<x<A.shape[1]-1 and A[y,x]<128: x-=d
        while 0<x<A.shape[1]-1 and A[y,x]>=128: x+=d
        return x
      ex=edge(eyes[0][0],eyes[0][1]); eyes[0][0]=ex-d*0.30*u
      mx=edge(mo[0],mo[1]); mo[0]=mx-d*0.04*u
      fix[ch][k]={'eyes':eyes,'mouth':mo,'u':round(u,1)}
    else:
      u=abs(eyes[1][0]-eyes[0][0]); fix[ch][k]={'eyes':eyes,'mouth':mo,'u':round(u,1)}
    bg=Image.new('RGBA',im.size,(255,0,255,255)); bg.alpha_composite(im); dr=ImageDraw.Draw(bg)
    for e in eyes: dr.ellipse((e[0]-3,e[1]-3,e[0]+3,e[1]+3),outline='lime',width=2)
    dr.ellipse((mo[0]-3,mo[1]-3,mo[0]+3,mo[1]+3),outline='cyan',width=2)
    cx=(sum(e[0] for e in eyes)/len(eyes)+mo[0])/2; cy=(eyes[0][1]+mo[1])/2; r=int(u*1.3)
    t=bg.crop((int(cx-r),int(cy-r),int(cx+r),int(cy+r))).resize((240,240)); ImageDraw.Draw(t).text((4,4),ch+' '+k,fill='white'); tiles.append(t)
json.dump(fix,open('/tmp/facefix.json','w'),indent=0)
W=7;out=Image.new('RGB',(240*W,240*((len(tiles)+W-1)//W)))
for i,t in enumerate(tiles): out.paste(t,((i%W)*240,(i//W)*240))
out.save('/tmp/facemarks.png')
