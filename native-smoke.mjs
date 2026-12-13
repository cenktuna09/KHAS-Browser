/** Isolated smoke check. Uses a private pipe, never a network debugging port. */
import {spawn} from 'node:child_process'
import {existsSync,realpathSync,createReadStream} from 'node:fs'
import {mkdir,mkdtemp,writeFile} from 'node:fs/promises'
import {join,resolve,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import assert from 'node:assert/strict'
const kind=process.argv[2]
assert(['Component','Baseline','KHAS','fixture'].includes(kind))
const fixture=kind==='fixture'
const fallback=process.argv.includes('--fallback')
const portable=process.argv.includes('--portable')
if(portable)assert(kind==='KHAS')
const exe=portable?resolve('out/verification/KHAS-Browser-0.1.1-Windows-x64/Browser/brave.exe'):
  fixture?'C:/Program Files/Google/Chrome/Application/chrome.exe':resolve('D:/KHASBuild/src/out',fallback?'Component':kind,'brave.exe')
if(fallback)assert(kind==='KHAS' && !existsSync(join(dirname(exe),'khas','flyhigh.dll')))
assert(existsSync(exe),'Missing build '+exe)
const root=resolve('profiles')
await mkdir(root,{recursive:true})
await mkdir('results',{recursive:true})
assert.equal(realpathSync.native(root).toLowerCase(),root.toLowerCase())
const profile=await mkdtemp(join(root,kind+'-'))
const args=['--user-data-dir='+profile,'--remote-debugging-pipe','--no-first-run','--no-default-browser-check','about:blank']
if(fixture)args.unshift('--headless=new')
const proc=spawn(exe,args,{windowsHide:true,stdio:['ignore','ignore','ignore','pipe','pipe']})
const exited=once(proc,'exit')
let next=1,buf=''
const requests=new Map()
function send(method,params={},sessionId){
  return new Promise((resolve,reject)=>{
    const id=next++
    const timer=setTimeout(()=>{requests.delete(id);reject(Error('Timeout '+method))},30000)
    requests.set(id,msg=>{
      clearTimeout(timer)
      msg.error?reject(Error(method+' failed '+msg.error.code)):resolve(msg.result)
    })
    proc.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
  })
}
proc.stdio[4].setEncoding('utf8')
proc.stdio[4].on('data',chunk=>{
  buf+=chunk
  let end
  while((end=buf.indexOf('\0'))!==-1){
    const message=JSON.parse(buf.slice(0,end))
    buf=buf.slice(end+1)
    requests.get(message.id)?.(message)
    requests.delete(message.id)
  }
})
let evidence
try {
  const {targetId}=await send('Target.createTarget',{url:'about:blank'})
  const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true})
  await send('Page.navigate',{url:'chrome://version/'},sessionId)
  for(let i=0;i<100;i++){
    await delay(150)
    const {result}=await send('Runtime.evaluate',{returnByValue:true,expression:`(()=>{
      const get=id=>document.getElementById(id)?.textContent?.trim()||''
      return {application:document.getElementById('version')?.previousElementSibling?.textContent.trim(),path:get('executable_path'),profile:get('profile_path'),version:get('version'),
              sandboxFlag:/--no-sandbox|--disable-web-security/.test(get('command_line'))}
    })()`},sessionId)
    if(result.value?.profile && existsSync(result.value.profile) && existsSync(result.value.path)){
      evidence=result.value
      break
    }
  }
  assert(evidence,'no verified version data')
  assert.equal(realpathSync.native(evidence.path).toLowerCase(),realpathSync.native(exe).toLowerCase())
  assert.equal(dirname(realpathSync.native(evidence.profile)).toLowerCase(),profile.toLowerCase())
  assert(!evidence.sandboxFlag)
  assert(evidence.version)
  if(kind==='KHAS')assert.match(evidence.application,/KHAS/i)
  if(kind==='Component'||kind==='Baseline')assert.match(evidence.application,/Brave/i)
  if(fixture)assert.match(evidence.application,/Chrome/i)
  const hash=createHash('sha256')
  for await (const chunk of createReadStream(exe))hash.update(chunk)
  evidence.sha256=hash.digest('hex')
  evidence.kind=kind
  evidence.timestamp=new Date().toISOString()
  if(portable){
    await send('Page.navigate',{url:'chrome://credits/'},sessionId)
    for(let i=0;i<60;i++){
      await delay(250)
      const {result}=await send('Runtime.evaluate',{returnByValue:true,expression:
        'document.querySelectorAll(".product").length'},sessionId)
      evidence.credits=result.value
      if(evidence.credits>700)break
    }
    assert(evidence.credits>700,'Missing third-party credits')
    console.log(evidence.credits,'credit entries')
  }
  if(kind==='KHAS' && process.argv.includes('--panel')){
    const {testPanel}=await import('./panel-test.mjs')
    await testPanel({send,sessionId,targetId,delay})
  }
} finally {
  if(proc.exitCode===null)await send('Browser.close').catch(()=>{})
  const [status]=await Promise.race([exited,delay(25000,null,{ref:false}).then(()=>{throw Error('Browser shutdown timeout')})])
  assert.equal(status,0)
}
await writeFile('results/smoke-'+(fallback?'fallback':kind)+'.json',JSON.stringify(evidence,null,2))
console.log(kind,'executable and profile verified, clean shutdown')

