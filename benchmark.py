import sys, os, subprocess, json, time
from pathlib import Path
import numpy as np
from PIL import Image,ImageDraw
W,H=640,360
root=Path("results")
root.mkdir(exist_ok=True)
def truth(t):
    im=Image.new('RGBA',(W,H),'#102036')
    d=ImageDraw.Draw(im)
    for x in range(0,W,40): d.line((x,0,x,H),fill='#23334b')
    x=320-abs((t*228)%540-270)
    y=180-abs((t*146)%240-120)+60
    d.ellipse((x-22,y-22,x+22,y+22),fill='#ff8733')
    return im.tobytes()
def encode(name,fps,frames):
    p=subprocess.run(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgba','-s','640x360','-framerate',str(fps),'-i','-','-c:v','libvpx-vp9','-pix_fmt','yuv420p','-lossless','1','-threads','4',str(root/name)],input=b''.join(frames),check=True)
def pixels(buf):
    return np.frombuffer(buf,np.uint8).reshape(H,W,4)[:,:,:3].astype(float)
def center(img):
    y,x=np.where(img[:,:,0]>160)
    if not len(x): raise ValueError('ball lost')
    return np.array([x.mean(),y.mean()])
if __name__=='__main__':
    clip=root/'input.webm'
    encode(clip.name,14,[truth(i/14) for i in range(57)])
    data=subprocess.check_output(['ffmpeg','-loglevel','error','-i',str(clip),'-pix_fmt','rgba','-f','rawvideo','-'])
    stride=W*H*4
    frames=[data[i:i+stride] for i in range(0,len(data),stride)]
    assert len(frames)==57
    sys.path.insert(0,'flyhigh/bindings/python')
    os.environ['FLYHIGH_LIB']=str(next(Path('flyhigh-v0.21.0-windows-x86_64').rglob('flyhigh.dll')).resolve())
    import flyhigh as fh
    engine=fh.Engine()
    (root/"device.json").write_text(json.dumps(engine.info(),indent=2))
    model=fh.Model('flyhigh/models')
    s=fh.Session(engine,model,W,H)
    a,b,o=s.add_input(),s.add_input(),s.add_output()
    s.warm_up()
    for rate in [28,30]:
        rows=[]
        output=[]
        for i in range(rate*4):
            k,r=divmod(i*14,rate)
            start=time.perf_counter()
            gpu=None
            if r:
                s.write(a,frames[k])
                s.write(b,frames[k+1])
                gpu=s.pair_timed(a,b)
                mid=s.mid_timed(r/rate,o)
                buf=s.read(o)
            else: buf=frames[k]
            ms=(time.perf_counter()-start)*1000
            output.append(buf)
            pred,ref=pixels(buf),pixels(truth(i/rate))
            rows.append(dict(frame=i,generated=bool(r),pair_gpu=gpu,mid_gpu=mid if r else None,host_ms=ms,error_px=float(np.linalg.norm(center(pred)-center(ref))),mae=float(abs(pred-ref).mean())))
        (root/f'{rate}.json').write_text(json.dumps(rows,indent=2))
        print(rate,len(output),sum(x['generated'] for x in rows),rows[1])
        encode(f'output{rate}.webm',rate,output)


