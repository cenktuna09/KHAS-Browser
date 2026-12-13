import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
const server=createServer(async(req,res)=>{
 const file=req.url.split('?')[0]==='/'?'index.html':req.url.slice(1)
 if(file==='favicon.ico'){res.writeHead(204).end();return}
 if(file==='results/input.webm'){
   const buf=await readFile(file)
   const match=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'')
   const start=Number(match?.[1]||0),end=Math.min(Number(match?.[2]||buf.length-1),buf.length-1)
   if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+buf.length}).end();return}
   res.setHeader('Accept-Ranges','bytes')
   res.setHeader('Content-Type','video/webm')
   res.setHeader('Content-Length',end-start+1)
   if(match)res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+buf.length})
   res.end(buf.subarray(start,end+1));return
 }
 if(!/^(workload\.js|video\.html|index\.html|live\.js|node_modules\/three\/build\/three\.(module|core)\.js|flyhigh-v0\.21\.0-web\/(models|pkg)\/[\w.-]+)$/.test(file)){res.writeHead(404).end();return}
 try{const data=await readFile(file);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.wasm')?'application/wasm':file.endsWith('.html')?'text/html;charset=utf-8':'application/octet-stream');res.end(data)}catch{res.writeHead(404).end()}
})
const study=process.argv.includes('--study')
const port=study?8766:8765
server.listen(port,'127.0.0.1')
const reference=process.argv.includes('--reference')
const playback=process.argv.includes('--video')
if(study||playback||reference||process.argv.includes('--test')){
 let browser
 try{
 browser=await chromium.launch({channel:'chrome',chromiumSandbox:true,headless:true})
 const page=await browser.newPage()
 page.on('pageerror',console.error)
 page.on('console',m=>console.log(m.text().slice(0,200)))
 if(study){
   await (await import('./study.mjs')).runStudy(page,port,browser.version())
 }else if(playback){
 await page.goto('http://127.0.0.1:8765/video.html')
 const result=await page.locator('video').evaluate(async v=>{
   v.muted=true
   await v.play()
   const frame=()=>new Promise(r=>v.requestVideoFrameCallback((t,f)=>r(f.mediaTime)))
   const warmup=[]
   for(let i=0;i<5;i++)warmup.push(await frame())
   const pts=[]
   for(let i=0;i<20;i++)pts.push(await frame())
   v.pause()
   const pausedAt=v.currentTime
   await new Promise(r=>setTimeout(r,250))
   if(!v.paused||v.currentTime!==pausedAt)throw Error('pause')
   const seeked=new Promise(r=>v.addEventListener('seeked',r,{once:true}))
   v.currentTime=2.5
   await seeked
   await v.play()
   const afterSeek=await frame()
   return {warmup,pts,pausedAt,afterSeek,width:v.videoWidth,height:v.videoHeight}
 },null,{timeout:15000})
 const rate=19/(result.pts.at(-1)-result.pts[0])
 if(Math.abs(rate-14)>.2||Math.abs(result.afterSeek-2.5)>.15)throw Error(JSON.stringify(result))
 await page.evaluate(()=>document.querySelector('video').requestFullscreen())
 await page.waitForFunction(()=>!!document.fullscreenElement)
 await page.evaluate(()=>document.exitFullscreen())
 await page.waitForFunction(()=>!document.fullscreenElement)
 await writeFile('results/playback.json',JSON.stringify({...result,rate,fullscreen:true},null,2))
 console.log('decoded FPS',rate,'seek',result.afterSeek)
 }else if(reference){
 const dir='results/reference'
 await mkdir(dir,{recursive:true})
 await page.goto('http://127.0.0.1:8765/?reference')
 const index=[]
 for(let i=0;i<=168;i++){
   const {image,...metadata}=await page.evaluate(()=>captureReference())
   await writeFile(dir+'/'+i+'.png',Buffer.from(image.split(',')[1],'base64'))
   index.push(metadata)
 }
 await writeFile(dir+'/index.json',JSON.stringify(index))
 console.log('reference frames',index.length)
 }else{
 await page.goto('http://127.0.0.1:8765')
 await page.waitForFunction(()=>window.ready,null,{timeout:20000})
 for(let i=0;i<3;i++)for(const mode of ['off','fixed','auto']){
 await page.selectOption('select',mode)
 await page.waitForTimeout(1500)
 await page.waitForFunction(()=>window.startTrial())
 await page.click('canvas',{position:{x:200,y:120}})
 await page.waitForTimeout(4000)
 const data=await page.evaluate(()=>samples)
 if(!data.some(s=>s.kind==='input')||!data.some(s=>s.kind==='original'))throw Error('input or draw missing')
 const n=data.filter(s=>s.kind==='generated').length
 console.log(mode,n)
 await writeFile('results/'+mode+i+'.json',JSON.stringify(data))
 if((mode==='off')!==(n===0))throw Error(mode)
 }
 await page.selectOption('select','off')
 await page.waitForTimeout(500)
 if(await page.evaluate(()=>samples.slice(-6).some(s=>s.kind==='generated')))throw Error('frame after stop')
 await page.screenshot({path:'results/live.png'})
 }
 }finally{await browser?.close();server.close()}
}

