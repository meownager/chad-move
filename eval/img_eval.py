import sys,json,itertools,numpy as np
from pathlib import Path
from PIL import Image,ImageFilter
D=Path(__file__).parent/'imgs'
NAMES='astronaut camera coffee chelsea rocket coins page text moon brick grass gravel hubble_deep_field immunohistochemistry retina'.split()
def motion(im,k=21):
    K=np.zeros((k,k));K[k//2]=1/k;a=np.asarray(im,float)
    from scipy.ndimage import convolve
    return Image.fromarray(np.clip(np.stack([convolve(a[...,c],K) for c in range(3)],-1),0,255).astype('uint8'))
def scale(im,f):return Image.fromarray(np.clip(np.asarray(im,float)*f[0]+f[1],0,255).astype('uint8'))
def noise(im,s):return Image.fromarray(np.clip(np.asarray(im,float)+np.random.default_rng(0).normal(0,s,np.asarray(im).shape),0,255).astype('uint8'))
V={'orig':(0,lambda i:i),'jpeg60':(0,None),'noise4':(0,lambda i:noise(i,4)),'dim70':(0,lambda i:scale(i,(.7,0))),
 'blur3':(1,lambda i:i.filter(ImageFilter.GaussianBlur(3))),'blur6':(1,lambda i:i.filter(ImageFilter.GaussianBlur(6))),'motion21':(1,motion),
 'dark15':(1,lambda i:scale(i,(.15,0))),'overexp':(1,lambda i:scale(i,(.3,200))),'lowres':(1,lambda i:i.resize((i.width*360//max(i.size),i.height*360//max(i.size))))}
def gen():
    import skimage.data as sd
    D.mkdir(exist_ok=True);lab={}
    for n in NAMES:
        a=getattr(sd,n)();a=np.stack([a]*3,-1) if a.ndim==2 else a[...,:3]
        if a.dtype!=np.uint8:a=(255*(a-a.min())/(np.ptp(a)or 1)).astype('uint8')
        im=Image.fromarray(a);s=1280/max(im.size);im=im.resize((round(im.width*s),round(im.height*s)),Image.LANCZOS)
        for v,(y,f) in V.items():
            p=D/f'{n}__{v}.jpg';(im if f is None else f(im)).save(p,quality=60 if v=='jpeg60' else 92);lab[p.name]={'bad':y,'var':v,'img':n}
    json.dump(lab,open(D/'labels.json','w'))
def pred(f,t):return f['sharp']<t[0] or f['bright']<t[1] or f['bright']>t[2] or f['minSide']<480
def prf(rows,t):
    tp=sum(r['bad'] and pred(r,t) for r in rows);fp=sum(not r['bad'] and pred(r,t) for r in rows);fn=sum(r['bad'] and not pred(r,t) for r in rows)
    p=tp/(tp+fp) if tp+fp else 1;rc=tp/(tp+fn) if tp+fn else 1;return p,rc,2*p*rc/(p+rc) if p+rc else 0
def score():
    lab=json.load(open(D/'labels.json'));ft=json.load(open(D/'features.json'))
    rows=[{**lab[k],**ft[k]} for k in lab];imgs=sorted({r['img'] for r in rows})
    tune=[r for r in rows if imgs.index(r['img'])%2==0];test=[r for r in rows if imgs.index(r['img'])%2]
    grid=itertools.product(range(5,401,5),range(20,81,5),range(200,251,5))
    best=max(grid,key=lambda t:(prf(tune,t)[2],prf(tune,t)[0]))
    p,r,f=prf(test,best);d=prf(test,(60,50,220))
    out=[f'## Photo quality gate (shipped `quality.js` run in headless Chromium)\n',
     f'Data: {len(imgs)} open-source scikit-image photos upscaled to 1280px × {len(V)} variants = {len(rows)} images. Tuned on {len({r["img"] for r in tune})} photos, tested on the other {len({r["img"] for r in test})} (no overlap).\n',
     f'| Thresholds (sharp, dark, bright) | Precision | Recall | F1 |\n|---|---|---|---|',
     f'| default (60, 50, 220) | {d[0]:.2f} | {d[1]:.2f} | {d[2]:.2f} |',f'| **tuned {best}** | **{p:.2f}** | **{r:.2f}** | **{f:.2f}** |\n',
     '| Variant | Label | Flagged on test set |\n|---|---|---|']
    for v,(y,_) in V.items():
        rs=[x for x in test if x['var']==v];out.append(f'| {v} | {"bad" if y else "good"} | {sum(pred(x,best) for x in rs)}/{len(rs)} |')
    print('\n'.join(out));print(json.dumps({'sharp':best[0],'dark':best[1],'bright':best[2]}),file=sys.stderr)
{'gen':gen,'score':score}[sys.argv[1]]()
