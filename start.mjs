import {spawn} from 'node:child_process'
import {access, mkdir, realpath} from 'node:fs/promises'
import {resolve} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {once} from 'node:events'
import assert from 'node:assert/strict'
process.chdir(import.meta.dirname)
const base='http://127.0.0.1:8765'
const app='D:/KHASBuild/src/out/KHAS/'
const profile=resolve('profiles/KHAS')
const options={detached:true,windowsHide:true,stdio:'ignore'}
async function ready(){
  try {
    const r=await fetch(base+'/video.html',{redirect:'error',signal:AbortSignal.timeout(800)})
    return r.ok && (await r.text()).includes('KHAS • 14 FPS')
  } catch {return false}
}
if(!await ready()){
  const lab=spawn(process.execPath,['lab.mjs'],options)
  lab.unref()
  for(let i=0;i<40 && !await ready() && lab.exitCode===null;i++)await delay(150)
  assert(await ready(),'KHAS test sunucusu 8765 portunda açılamadı')
}
if(!process.argv.includes('--lab-only')){
  await Promise.all(['brave.exe','khas/flyhigh.dll','khas/models/flyhighfg.bin'].map(file=>access(app+file)))
  await mkdir(profile,{recursive:true})
  assert.equal((await realpath(profile)).toLowerCase(),profile.toLowerCase())
  const browser=spawn(app+'brave.exe',['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',base+'/video.html'],{...options,windowsHide:false})
  await once(browser,'spawn')
  browser.unref()
}
