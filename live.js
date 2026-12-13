import * as T from './node_modules/three/build/three.module.js'
import init,{FhEngine} from './flyhigh-v0.21.0-web/pkg/flyhigh_web.js'
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),label=document.querySelector('output'),mode=document.querySelector('select')
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(640,360)
const scene=new T.Scene(),camera=new T.OrthographicCamera(-320,320,180,-180,1,800)
camera.position.z=400
scene.background=new T.Color(0x152b44)
const ball=new T.Mesh(new T.SphereGeometry(22,48,32),new T.MeshStandardMaterial({color:0xff853b}))
const grid=new T.GridHelper(640,16,0x315570,0x25425d)
grid.rotation.x=Math.PI/2
grid.position.z=-40
const light=new T.DirectionalLight(0xffffff,3)
light.position.set(-2,4,3)
scene.add(grid,ball,light,new T.AmbientLight(0xffffff,1))
const v=new T.Vector2(215,127)
canvas.onclick=e=>{
 const r=canvas.getBoundingClientRect()
 samples.push({kind:'input',at:performance.now(),mode:mode.value})
 v.set((e.clientX-r.left)*640/r.width-320-ball.position.x,180-(e.clientY-r.top)*360/r.height-ball.position.y).normalize().multiplyScalar(380)
}
let s,a,b,out,last=performance.now(),next=last,prev=null,pending=[],cost=0,busy=false,epoch=0
const period=1000/14
let gpuCost=0
let load=null,passes=0,trial=null
const study=location.search==='?study'
const changes=[[215,127],[-375,60],[80,160],[-440,-245],[265,-40],[0,0]]
function advanceTrial(t){
  let from=trial.last
  while(from<t){
    const end=Math.min(t,trial.next)
    advance((end-from)/1000)
    from=end
    if(end===trial.next){
      trial.step=(trial.step+1)%changes.length
      v.set(...changes[trial.step])
      samples.push({kind:'input',at:performance.now(),planned:end,step:trial.step})
      trial.next+=2500
    }
  }
  trial.last=Math.max(t,trial.last)
}
window.startTrial=()=>{
 if(busy) return false
 reset()
 cost=gpuCost=0
 ball.position.set(0,0,0)
 v.set(215,127)
 next=last=performance.now()
 samples.length=0
 if(study)trial={last,next:last+2500,step:0,start:last}
 return true
}
window.samples=[]
function reset(){epoch++;prev=null;pending=[]}
mode.onchange=reset
document.onvisibilitychange=reset
function fail(err){reset();mode.value='off';mode.disabled=true;label.textContent='Orijinal görüntü • '+err;console.error(err)}
async function setup(){
 await init()
 const get=file=>fetch('./flyhigh-v0.21.0-web/models/'+file)
 const engine=await FhEngine.create({})
 const model=engine.loadModel(await (await get('graph.json')).text(),await (await get('flyhighfg.json')).text(),new Uint8Array(await (await get('flyhighfg.bin')).arrayBuffer()))
 const session=engine.session(model,{width:640,height:360,fastRender:false,linearT:false})
 a=session.addInput();b=session.addInput();out=session.addOutput()
 session.warmUp()
 await engine.device().queue.onSubmittedWorkDone()
 engine.device().lost.then(()=>fail('GPU bağlantısı kesildi'))
 if(study){
   const info=engine.device().adapterInfo
   window.gpuAdapter=info?{vendor:info.vendor,architecture:info.architecture,device:info.device,description:info.description}:null
   load=await (await import('./workload.js')).makeWorkload(engine.device())
   window.configureLoad=n=>{passes=Math.max(0,Math.min(128,Math.floor(n)))}
   window.calibrate=async()=>{
     await load(1)
     const calibration=[]
     for(let i=0;i<5;i++)calibration.push(await load(2))
     return calibration
   }
 }
 s=session
 label.textContent='FlyHigh hazır • 640 × 360 • 14 FPS kaynak'
 window.ready=true
}
function show(img,kind,t){
 if(img instanceof ImageData)ctx.putImageData(img,0,0)
 else ctx.drawImage(img,0,0)
 samples.push({kind,t,at:performance.now(),mode:mode.value})
}
async function interpolate(t,token,midpoint){
 busy=true
 const started=performance.now()
 try{
 const pair=await s.pairTimed(a,b),mid=await s.midTimed(.5,out)
 const data=await s.readRgba(out)
 cost=performance.now()-started
 if(token===epoch){
 if(Number.isFinite(pair)&&Number.isFinite(mid))gpuCost=pair+mid
 samples.push({kind:'gpu',pair,mid,cost,t,mode:mode.value})
 if(cost<period/2) pending.push({img:new ImageData(new Uint8ClampedArray(data),640,360),due:next-period/2,t:midpoint})
 }
 }catch(e){fail(e)}finally{busy=false}
}
function advance(dt){
 for(const axis of ['x','y']){
 const limit=axis==='x'?298:158
 let x=ball.position[axis]+v[axis]*dt
 if(Math.abs(x)>limit){x=Math.sign(x)*2*limit-x;v[axis]*=-1}
 ball.position[axis]=x
 }
}
function tick(t){
 requestAnimationFrame(tick)
 let dt=Math.max(0,Math.min(.1,(t-last)/1000));last=t
 if(trial)advanceTrial(t)
 else advance(dt)
 if(t>=next){
 next+=period
 if(t-next>period){reset();next=t+period}
 renderer.render(scene,camera)
 const img=renderer.domElement
 samples.push({kind:'source',t,mode:mode.value,x:ball.position.x,y:ball.position.y})
 if(load&&passes){
   const current=trial
   load(passes).then(ms=>{if(current===trial)samples.push({kind:'queue',t,ms,passes})}).catch(fail)
 }
 if(!s||mode.value==='off'||busy){show(img,'original',t);reset()}
 else try{
 ;[a,b]=[b,a]
 s.pushCanvas(b,img)
 if(prev){
 show(prev.img,'original',prev.t)
 const motion=ball.position.distanceTo(prev.pos)
 const budget=gpuCost<period*.35&&cost<period*.45
 const request=mode.value==='fixed'||(motion>1&&motion<32&&(budget||Math.floor(t/period)%7===0))
 samples.push({kind:'decision',motion,gpuCost,cost,request,t,mode:mode.value})
 if(request)interpolate(t,epoch,(prev.t+t)/2)
 }
 const copy=document.createElement('canvas')
 copy.width=640;copy.height=360;copy.getContext('2d').drawImage(img,0,0)
 prev={img:copy,pos:ball.position.clone(),t}
 }catch(e){fail(e);show(img,'original',t)}
 pending=[]
 }else if(pending.length&&t>=pending[0].due){
 const m=pending.shift();show(m.img,'generated',m.t)
 }
 if(samples.length>20000)samples.splice(0,10000)
}
if(location.search==='?reference'){
 // This path never runs the live loop and never instantiates FlyHigh.
 window.captureReference=()=>{
   renderer.render(scene,camera)
   const image=renderer.domElement.toDataURL()
   const position=ball.position.toArray()
   const before=v.clone()
   advance(1/28)
   return {image,position,bounce:!before.equals(v)}
 }
}else{
 requestAnimationFrame(tick)
 if(location.search==='?native'){
   mode.hidden=true
   label.textContent='14 FPS kaynak · Ctrl+Shift+K ile KHAS Engine panelini açın'
 }else setup().catch(fail)
}


