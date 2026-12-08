import sys, numpy as np, cv2
from PIL import Image
for p in sys.argv[1:]:
    im=np.asarray(Image.open(p).convert('RGB')).astype(np.int16)
    bg=np.median(np.concatenate([im[:8].reshape(-1,3),im[-8:].reshape(-1,3)]),0)
    d=np.abs(im-bg).sum(2); m=(d>40).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((15,15),np.uint8))
    n,lab,st,c=cv2.connectedComponentsWithStats(m)
    bl=[s for s in st[1:] if s[4]>4000]
    bl.sort(key=lambda s:(s[0]))
    print(p.split('/')[-1], im.shape[1],im.shape[0], 'bg',bg.astype(int).tolist())
    for s in bl: print('   x%d y%d w%d h%d a%d'%tuple(s))
