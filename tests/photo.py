# מדמה צילום בטלפון: זווית, סיבוב, קימור דף, צל, טשטוש ורעש
import sys, json, numpy as np
from PIL import Image, ImageFilter
def go(name, var, amt):
    im = np.asarray(Image.open(f'syn/{name}.png').convert('RGB')).astype(np.float32); H, W = im.shape[:2]
    t = json.load(open(f'syn/{name}.json')); rng = np.random.default_rng(hash((ord(name), var)) % 2**32)
    ow, oh = 2100, 2500
    src = np.array([[0,0],[W,0],[W,H],[0,H]], float); a = np.deg2rad(rng.uniform(-1,1)*4*amt)
    c = np.array([ow/2, oh/2]); k = .78
    dst = (src - [W/2,H/2]) * k; dst = dst @ np.array([[np.cos(a),np.sin(a)],[-np.sin(a),np.cos(a)]]) + c + rng.uniform(-1,1,(4,2))*90*amt
    A=[];B=[]
    for (x,y),(u,v) in zip(dst,src):
        A += [[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]; B += [u,v]
    m = np.linalg.solve(np.array(A),np.array(B))
    y, x = np.mgrid[0:oh,0:ow].astype(np.float32); bend = 26*amt
    xx = x + bend*.5*np.sin(y/oh*2.6+var); yy = y + bend*np.sin(x/ow*3.4+var*1.7)
    d = m[6]*xx+m[7]*yy+1; u=(m[0]*xx+m[1]*yy+m[2])/d; v=(m[3]*xx+m[4]*yy+m[5])/d
    ok=(u>=0)&(v>=0)&(u<W-1)&(v<H-1); u=np.clip(u,0,W-2); v=np.clip(v,0,H-2); i=u.astype(int); j=v.astype(int); fx=(u-i)[...,None]; fy=(v-j)[...,None]
    o=(im[j,i]*(1-fx)+im[j,i+1]*fx)*(1-fy)+(im[j+1,i]*(1-fx)+im[j+1,i+1]*fx)*fy
    o[~ok]=[92,64,44]
    light = 1-.42*amt*np.clip((x/ow*.7+y/oh*.6)-.25,0,1); s = 1/(1+np.exp(-(x*.8+y*.5-1750)/60)); light*=1-.22*amt*s
    o*=light[...,None]*np.array([1.0,.955,.86])
    im2=Image.fromarray(np.clip(o,0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1+.5*amt))
    o=np.asarray(im2).astype(np.float32)+rng.normal(0,5,(oh,ow,3)); Image.fromarray(np.clip(o,0,255).astype(np.uint8)).save(f'syn/{name}{var}.jpg',quality=82)
go(sys.argv[1], int(sys.argv[2]), float(sys.argv[3]))
