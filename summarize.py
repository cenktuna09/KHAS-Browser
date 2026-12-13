import json,numpy as np
from pathlib import Path
p=Path('results')
def load(n):return json.loads((p/(n+'.json')).read_text())
def stats(x):
    return np.round(np.percentile(x,[50,95]),3).tolist() if len(x) else None
report={}
for rate in ['28','30']:
    rows=[x for x in load(rate) if x['generated']]
    report[rate]={k:stats([x[k] for x in rows if x[k]!=None]) for k in ['error_px','mae','host_ms','pair_gpu','mid_gpu']}
for mode in ['off','fixed','auto']:
    runs=[]
    for i in range(3):
        rows=load(mode+str(i))
        drawn=[x for x in rows if x['kind'] in ('original','generated')]
        duration=(drawn[-1]['at']-drawn[0]['at'])/1000
        gpu=[x['pair']+x['mid'] for x in rows if x['kind']=='gpu' and None not in (x['pair'],x['mid'])]
        def fps(kind,key):
            t=[x[key] for x in rows if x['kind']==kind]
            return round((len(t)-1)*1000/(t[-1]-t[0]),2) if len(t)>1 else 0
        runs.append(dict(source_fps=fps('source','t'),generated_fps=fps('generated','at'),source_count=sum(x['kind']=='source' for x in rows),generated_count=sum(x['kind']=='generated' for x in rows),canvas_fps=round((len(drawn)-1)/duration,2),interval_ms=stats(np.diff([x['at'] for x in drawn])),age_ms=stats([x['at']-x['t'] for x in drawn]),gpu_ms=stats(gpu),gpu_samples=len(gpu)))
    report[mode]=runs
(p/'summary.json').write_text(json.dumps(report,indent=2))
for k,v in report.items():print(k,v[0] if isinstance(v,list) else v)

