"""Offline only. Hold odd frames out of the GPU input path."""
import os, sys, json
from pathlib import Path
import numpy as np
from PIL import Image
from benchmark import W,H,root,pixels,center

sys.path.insert(0,'flyhigh/bindings/python')
os.environ['FLYHIGH_LIB']=str(next(Path('flyhigh-v0.21.0-windows-x86_64').rglob('flyhigh.dll')).resolve())
import flyhigh as fh

folder=root/'reference'
index=json.loads((folder/'index.json').read_text())
assert len(index)==169
def read(i):
    with Image.open(folder/f'{i}.png') as im:
        return im.convert('RGBA').tobytes()
def metrics(x,y):
    pred,ref=pixels(x),pixels(y)
    mask=ref[:,:,0]>160
    est=pred[:,:,0]>160
    return dict(error_px=float(np.linalg.norm(center(pred)-center(ref))),
                mae=float(abs(pred-ref).mean()),
                ball_mae=float(abs(pred-ref)[mask|est].mean()),
                iou=float((mask&est).sum()/(mask|est).sum()))
engine=fh.Engine()
model=fh.Model('flyhigh/models')
s=fh.Session(engine,model,W,H,fast_render=False,linear_t=False)
a,b,o=s.add_input(),s.add_input(),s.add_output()
s.warm_up()
rows=[]
for i in range(1,len(index)-1,2):
    left,right=read(i-1),read(i+1)
    s.write(a,left)
    s.write(b,right)
    s.pair_timed(a,b)
    s.mid_timed(.5,o)
    result=s.read(o)
    target=read(i)
    collision=index[i-1]['bounce'] or index[i]['bounce']
    rows.append(dict(i=i,collision=collision,fixed=metrics(result,target),hold=metrics(left,target)))
    if collision:
        strip=Image.new('RGBA',(W*3,H))
        for j,buf in enumerate([left,result,target]):
            strip.paste(Image.frombytes('RGBA',(W,H),buf),(j*W,0))
        strip.save(root/f'collision-{i}.png')
def summary(subset):
    return {mode:{k:np.round(np.percentile([x[mode][k] for x in subset],[50,95]),4).tolist()
                  for k in subset[0][mode]} for mode in ['hold','fixed']}
hits=[r for r in rows if r['collision']]
assert hits and len(rows)==84
report=dict(device=engine.info(),all=summary(rows),collision=summary(hits),hits=len(hits),rows=rows)
(root/'quality.json').write_text(json.dumps(report,indent=2))
print(len(hits),report['all'],report['collision'])
