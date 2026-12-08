# defringe.py: take the paper-white halo off a painted cutout. The cut from a white page leaves its
# outermost, half-transparent pixel ring mixed with the white page, so at game size the figure shows a
# pale line just outside its ink. Those soft pixels take the colour of the solid painting beside them
# (the ink line), keeping their transparency; stray pale specks on the very edge are dropped.
import numpy as np, cv2
from PIL import Image
def defringe(im, solid=200):
    a = np.array(im.convert('RGBA')).astype(np.float32)
    A = a[..., 3]; c = a[..., :3].copy()
    known = (A >= solid).astype(np.float32)
    k = np.ones((3, 3), np.float32)
    for _ in range(3):  # bleed the solid colour outward, three pixels
        w = cv2.filter2D(known, -1, k, borderType=cv2.BORDER_CONSTANT)
        s = cv2.filter2D(c * known[..., None], -1, k, borderType=cv2.BORDER_CONSTANT)
        new = (known == 0) & (w > 0)
        c[new] = s[new] / w[new][:, None]
        known = np.maximum(known, new.astype(np.float32))
    # a solid but pale, grey pixel touching the outside is page, not painting
    out = cv2.dilate((A < 8).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    L = a[..., :3].mean(2); S = a[..., :3].max(2) - a[..., :3].min(2)
    A[out & (A >= solid) & (L > 228) & (S < 18)] = 0
    a[..., :3] = c; a[..., 3] = A
    return Image.fromarray(a.round().clip(0, 255).astype(np.uint8), 'RGBA')
if __name__ == '__main__':
    import sys
    defringe(Image.open(sys.argv[1])).save(sys.argv[2])
