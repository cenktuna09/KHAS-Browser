"""Summarize controlled Three.js runs. Times describe software events only."""
import json, argparse
from pathlib import Path
import numpy as np

def percentiles(values):
    return np.round(np.percentile(values,[50,95]),4).tolist() if len(values) else None

def measure(rows):
    def events(kind):
        return [x for x in rows if x["kind"]==kind]
    src=events("source")
    draws=[x for x in rows if x['kind'] in ('original','generated')]
    times=np.array([x['at'] for x in draws])
    dt=np.diff(times)
    assert len(src)>2 and len(dt)>2 and np.all(dt>0)
    service=[x["pair"]+x["mid"] for x in events("gpu") if None not in (x["pair"],x["mid"])]
    latency=[]
    for cmd in events("input"):
        # First exact source image reflecting the simulation change, excluding
        # interpolated frames that may contain partial motion from before it.
        first=next((x for x in draws if x['kind']=='original' and x['t']>=cmd['planned']),None)
        if first: latency.append(first["at"]-cmd["planned"])
    source_seconds=(src[-1]['t']-src[0]['t'])/1000
    return dict(source_fps=round((len(src)-1)/source_seconds,3),
                generated_fps=round(len(events("gpu"))/source_seconds,3),
                generated_draw_fps=round(len(events("generated"))/source_seconds,3),
                canvas_fps=round(1000/np.mean(dt),3),
                intervals_ms=percentiles(dt),
                deviation_from_28fps_ms=percentiles(abs(dt-1000/28)),
                age_ms=percentiles([x['at']-x['t'] for x in draws]),
                scripted_change_to_original_ms=percentiles(latency),
                gpu_ms=percentiles(service),gpu_count=len(service),
                extra_queue_completion_ms=percentiles([x['ms'] for x in events('queue') if x['ms'] is not None]),
                host_ms=percentiles([x['cost'] for x in events('gpu')]),
                skipped=sum(not x['request'] for x in events('decision')),
                missing_mid_draws=len(events('gpu'))-len(events('generated')))
def summarize(folder):
    plan=json.loads((folder/'plan.json').read_text())
    runs={}
    build=Path("component3.log")
    build_start=build.stat().st_ctime if build.exists() else None
    # NTFS creation timestamp for this Windows build log. Output files are
    # written immediately after the recorded trial, excluding the warmup.
    if build.exists() and hasattr(build.stat(),"st_birthtime"):
        build_start=build.stat().st_birthtime
    for trial in plan['trials']:
        key='{load}-{mode}-{i}'.format(**trial)
        file=folder/(key+'.json')
        if not file.is_file(): continue
        data=json.loads(file.read_text())
        if 'runId' in plan:
            if not isinstance(data,dict) or data.get('runId')!=plan['runId']:continue
            rows=data['rows']
        else: rows=data
        src=[x['t'] for x in rows if x['kind']=='source']
        assert src[-1]-src[0]>=plan['duration']-300, key
        assert all(x.get('mode',trial['mode'])==trial['mode'] for x in rows)
        runs[key]=measure(rows)
        end=file.stat().st_mtime
        start=end-plan['duration']/1000
        runs[key]['approx_end_unix']=end
        if build_start:
            runs[key]['overlap_initial_component_build_s']=round(max(0,min(end,build.stat().st_mtime)-max(start,build_start)),2)
    result={'completed':len(runs),'planned':len(plan['trials']),'runs':runs,'paired_auto_minus_fixed':{}}
    if len(runs)==len(plan['trials']) and len(runs)>=60:
        rng=np.random.default_rng(5070)
        for load in ('low','high'):
            group={}
            for metric in ('deviation_from_28fps_ms','age_ms','scripted_change_to_original_ms'):
                diffs=np.array([runs[f'{load}-auto-{i}'][metric][1]-runs[f'{load}-fixed-{i}'][metric][1] for i in range(10)])
                bootstrap=rng.choice(diffs,size=(10000,10)).mean(axis=1)
                group[metric]={'mean_p95_delta':float(diffs.mean()),'paired_bootstrap_95_ci':np.percentile(bootstrap,[2.5,97.5]).tolist()}
            result['paired_auto_minus_fixed'][load]=group
    (folder/'report.json').write_text(json.dumps(result,indent=2))
    print(len(runs),'of',len(plan['trials']))
    for k,r in list(runs.items())[-6:]:
        print(k,r['canvas_fps'],r['deviation_from_28fps_ms'],r['skipped'],r['extra_queue_completion_ms'])
if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('--pilot',action='store_true')
    summarize(Path('results')/('pilot' if ap.parse_args().pilot else 'study'))

