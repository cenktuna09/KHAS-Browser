import {mkdir,writeFile} from 'node:fs/promises'
export async function runStudy(page,port,version){
  const pilot=process.argv.includes('--pilot')
  const dir='results/'+(pilot?'pilot':'study')
  await mkdir(dir,{recursive:true})
  await page.goto('http://127.0.0.1:'+port+'/?study')
  await page.waitForFunction(()=>window.ready,null,{timeout:30000})
  const calibration=await page.evaluate(()=>window.calibrate())
  const median=[...calibration].sort((x,y)=>x-y)[2]
  const passes=pilot?Math.min(128,Math.max(4,Math.round(288/median))):96
  const warmup=pilot?1000:10000, duration=pilot?15500:60000
  const trials=[]
  let seed=5070
  for(let i=0;i<(pilot?1:10);i++){
    const conditions=['low','high'].flatMap(load=>['off','fixed','auto'].map(mode=>({mode,load,i})))
    for(let k=conditions.length-1;k>0;k--){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const j=seed%(k+1)
      ;[conditions[k],conditions[j]]=[conditions[j],conditions[k]]
    }
    trials.push(...conditions)
  }
  const meta={version,warmup,duration,calibration,passes,trials,runId:Date.now(),size:[640,360],adapter:await page.evaluate(()=>window.gpuAdapter)}
  console.log(JSON.stringify({version,warmup,duration,calibration,passes}))
  await writeFile(dir+'/plan.json',JSON.stringify(meta,null,2))
  for(const {mode,load,i} of trials){
    await page.selectOption('select',mode)
    await page.evaluate(n=>window.configureLoad(n),load==='low'?0:passes)
    await page.waitForTimeout(warmup)
    await page.waitForFunction(()=>window.startTrial())
    await page.waitForTimeout(duration)
    const rows=await page.evaluate(()=>samples)
    if(!rows.some(x=>x.kind==='source')||!rows.some(x=>x.kind==='original'))throw Error('no frames')
    if(rows.some(x=>x.mode&&x.mode!==mode))throw Error('fallback '+mode)
    if(load==='high'&&!rows.some(x=>x.kind==='queue'&&x.ms>0))throw Error('no queue data')
    const count=kind=>rows.filter(x=>x.kind===kind).length
    const n=count('generated')
    if(mode==='off'&&n)throw Error('unexpected interpolation')
    console.log(i,load,mode,'sources',count('source'),'generated',n,'skips',rows.filter(x=>x.kind==='decision'&&!x.request).length)
    await writeFile(dir+'/'+load+'-'+mode+'-'+i+'.json',JSON.stringify({runId:meta.runId,rows}))
  }
}


