import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
export async function testPanel({send,sessionId,targetId,delay}){
  const call=(method,params={},sid=sessionId)=>send(method,params,sid)
  const evaluate=async(expression,sid=sessionId)=>{
    const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true},sid)
    assert(!r.exceptionDetails,'Evaluation failed '+r.exceptionDetails?.exception?.className)
    return r.result.value
  }
  const {windowId}=await send('Browser.getWindowForTarget',{targetId})
  await send('Browser.setWindowBounds',{windowId,bounds:{windowState:'normal'}})
  await delay(350)
  await send('Browser.setWindowBounds',{windowId,bounds:{width:1100,height:720}})
  const yt=process.argv.includes('--youtube')
  const game=process.argv.includes('--game')
  const url=yt?'https://www.youtube.com/watch?v=aqz-KE-bpKQ':game?'http://127.0.0.1:8765/':'http://127.0.0.1:8765/video.html'
  await call('Page.navigate',{url:game?url+'?native':url})
  await call('Page.bringToFront')
  await delay(1500)
  if(yt){
    for(let i=0;i<30 && !await evaluate('!!document.querySelector("video")');i++)await delay(500)
    console.log(await evaluate('({host:location.hostname,video:!!document.querySelector("video"),ready:document.querySelector("video")?.readyState})'))
  }
  if(!game)await evaluate('(()=>{const v=document.querySelector("video");v.muted=true;return Promise.race([v.play(),new Promise(r=>setTimeout(r,5000))])})()')
  const key={modifiers:10,key:'K',code:'KeyK',windowsVirtualKeyCode:75,nativeVirtualKeyCode:75}
  for(const type of ['rawKeyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,...key})
  await delay(4000)
  const {targetInfos}=await send('Target.getTargets',{filter:[{}]})
  let panel
  for(const t of targetInfos.filter(t=>/^(chrome|brave):\/\/(leo|ai-chat|aichat)/.test(t.url)&&t.type!=='tab')){
    const sid=(await send('Target.attachToTarget',{targetId:t.targetId,flatten:true})).sessionId
    if(await evaluate('!!document.querySelector("details summary")',sid)){panel=sid;break}
  }
  assert(panel,'KHAS panel unavailable')
  const ui=expression=>evaluate(expression,panel)
  await ui('document.querySelector("details summary").click()')
  const click=async index=>{
    await ui('document.querySelectorAll("details button")['+index+'].click()')
    await delay(400)
    return ui('document.querySelector("details output").textContent')
  }
  const results={viewport:await evaluate('[innerWidth,innerHeight,devicePixelRatio]')}
  const command=async text=>{
    assert(await ui(`(()=>{const e=document.querySelector('details input');e.focus();return document.activeElement===e})()`))
    await call('Input.insertText',{text},panel)
    for(const type of ['rawKeyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13},panel)
    await delay(450)
    return ui('document.querySelector("details output").textContent')
  }
  if(yt){
    const media=()=>evaluate('(()=>{const v=document.querySelector("video");return {t:v.currentTime,paused:v.paused,drm:!!v.mediaKeys,duration:v.duration,frames:v.getVideoPlaybackQuality().totalVideoFrames,ad:!!document.querySelector(".ad-showing"),audio:v.webkitAudioDecodedByteCount>0,full:!!document.fullscreenElement}})()')
    results.before=await media()
    console.log(results.before)
    assert(!results.before.drm && !results.before.ad && results.before.t>0)
    await click(1)
    results.clock=await evaluate(`new Promise(resolve=>{
      const v=document.querySelector('video'),d=[]
      function sample(now,m){
        d.push((v.currentTime-m.mediaTime)*1000+m.expectedDisplayTime-now)
        if(d.length<240)v.requestVideoFrameCallback(sample)
        else {const sorted=[...d].sort((a,b)=>a-b);resolve({n:d.length,p50:sorted[120],p95:sorted[228],start:d[0],end:d.at(-1)})}
      }
      v.requestVideoFrameCallback(sample)
    })`)
    results.double=await click(4)
    results.playing=await media()
    await evaluate('document.querySelector("video").pause()')
    await delay(1200)
    results.paused=await media()
    results.pauseReport=await click(4)
    await evaluate('document.querySelector("video").currentTime+=15')
    await delay(2000)
    results.seek=await media()
    await evaluate('document.querySelector("video").play()')
    await call('Page.bringToFront')
    const point=await evaluate('(()=>{const r=document.querySelector("video").getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
    await call('Input.dispatchMouseEvent',{type:'mouseMoved',...point})
    await delay(450)
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...point})
    await delay(500)
    console.log(await evaluate('({focus:document.hasFocus(),enabled:document.fullscreenEnabled,active:navigator.userActivation.isActive})'))
    await evaluate('document.querySelector("video").play()')
    await evaluate('window.fsChanges=[];document.addEventListener("fullscreenchange",()=>fsChanges.push([!!document.fullscreenElement,performance.now()]));document.querySelector(".ytp-fullscreen-button").click()')
    await delay(5500)
    results.full=await media()
    results.fsChanges=await evaluate('fsChanges')
    console.log(results.full,results.fsChanges)
    results.fullReport=await click(4)
    await evaluate('document.fullscreenElement && document.exitFullscreen()')
    await delay(1000)
    await click(1)
    await delay(3500)
    results.beforeSwitch=await click(4)
    const other=await send('Target.createTarget',{url:'about:blank'})
    await delay(1200)
    await send('Target.activateTarget',{targetId})
    await delay(1200)
    results.returnReport=await click(4)
    await send('Target.closeTarget',other)
    console.log(results.fullReport,results.beforeSwitch,results.returnReport)
    await writeFile('results/youtube.json',JSON.stringify(results,null,2))
    assert(results.playing.t>results.before.t && results.paused.paused && results.seek.t>results.paused.t+13 && results.full.full && results.returnReport==='Kapalı')
    assert.match(results.double,/GPU ortalaması/)
    assert.match(results.beforeSwitch,/GPU ortalaması/)
    assert.match(results.fullReport,/GPU ortalaması/)
    return
  }
  results.unknown=await command('Tüm sekmeleri oku')
  assert.equal(results.unknown,'Komut tanınmadı')
  results.initial=await click(4)
  assert.equal(results.initial,'Kapalı')
  if(process.argv.includes('--guard')){
    await call('Page.navigate',{url:'about:blank'})
    await delay(1000)
    results.unsupported=await click(1)
    assert.equal(results.unsupported,'Etkin sekme desteklenmiyor')
    await call('Page.navigate',{url})
    await delay(1400)
    results.returned=await click(4)
    assert.equal(results.returned,'Kapalı')
    await writeFile('results/guard.json',JSON.stringify(results,null,2))
    return
  }
  const source=async()=>evaluate(`(()=>{
    const v=document.querySelector('video')
    return {time:performance.now(),count:v?v.getVideoPlaybackQuality().totalVideoFrames:samples.filter(s=>s.kind==='original').length}
  })()`)
  const before=await source()
  if(process.argv.includes('--fallback')){
    results.request=await click(1)
    await delay(3000)
    results.recovered=await click(4)
    results.frames=(await source()).count-before.count
    assert.equal(results.recovered,'Kapalı')
    assert(results.frames>30)
    await writeFile('results/fallback.json',JSON.stringify(results,null,2))
    return
  }
  await delay(6000)
  const after=await source()
  results.offFPS=1000*(after.count-before.count)/(after.time-before.time)
  console.log('off',results.offFPS)
  assert(results.offFPS>11 && results.offFPS<16)
  for(const [key,i] of [['double',1],['anime30',2],['adaptive',3]]){
    console.log(key,i===2?await command('Bu sekmede 30 FPS anime modunu aç'):await click(i))
    if(game){
      await evaluate('document.querySelector("canvas").click()')
      assert(await evaluate("samples.some(s=>s.kind==='input') && !samples.some(s=>s.kind==='generated')"))
    }
    await delay(12000)
    results[key]=i===2?await command('Bu sekmedeki oynatma performansını açıkla'):await click(4)
    console.log(results[key])
  }
  results.off=await click(0)
  await writeFile(game?'results/panel-game.json':'results/panel.json',JSON.stringify(results,null,2))
  assert.equal(results.off,'Kapalı')
  for(const key of ['double','anime30','adaptive'])assert.match(results[key],/GPU ortalaması/)
}
