/** Windows x64 driver for a manually synchronized source tree.
 * No changes to Brave, the Windows registry, browser protections or process privileges.
 * Uses directory junctions and hard links already made by pnpm on NTFS.
 */
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {existsSync,lstatSync,readFileSync,realpathSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {pathToFileURL} from 'node:url'

const action=process.argv[2]||'probe'
assert(['probe','hooks','baseline','khas'].includes(action))
const brave=resolve('D:/KHASBuild/src/brave')
const src=dirname(brave)
process.chdir(brave)
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim()
assert.equal(process.arch,'x64')
assert.equal(process.platform,'win32')
assert.equal(git(brave,'rev-parse','HEAD'),'c144fb58e523f3bc40fc4c79ab9b306fc0416063')
assert.equal(git(src,'rev-parse','HEAD'),'feb46ee808abee961e9321277b70b55697d3f8ad')
assert.equal(process.versions.node,'26.13.1')
for(let dir=brave;dir!==dirname(dir);dir=dirname(dir)){
  assert(!dir.includes(' ')&&!lstatSync(dir).isSymbolicLink())
  assert.equal(realpathSync.native(dir).toLowerCase(),dir.toLowerCase())
}
const require=createRequire(resolve(brave,'package.json'))
const ts=require('typescript')
assert.equal(ts.version,'5.9.3')
const file=resolve(import.meta.dirname,'fork/components/ai_chat/resources/page/components/input_box/index.tsx')
const result=ts.transpileModule(readFileSync(file,'utf8'),{fileName:file,reportDiagnostics:true,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022}})
assert.equal(result.diagnostics.length,0)
console.log('Panel TSX syntax checked with TypeScript',ts.version)
const load=name=>import(pathToFileURL(resolve(brave,'build/commands/lib',name)).href)
const {default:config,Config,setConfigInstance}=await load('config.ts')
setConfigInstance(Config.load())
const {default:util}=await load('util.ts')
const {build}=await load('build.ts')
const {writeSisoRc}=await load('sisoUtils.ts')
const output='Component'
const options={target_arch:'x64',target_os:'win',C:output,
  ninja:['j:10'],gn:['symbol_level:0','blink_symbol_level:0','v8_symbol_level:0']}
config.depotToolsDir=resolve(src,'../depot_tools')
assert(existsSync(resolve(config.depotToolsDir,'gclient.bat')))
config.buildConfig='Component'
if(action==='probe'||action==='hooks')config.update(options)
assert.equal(config.braveCoreDir.toLowerCase(),brave.toLowerCase())
assert.equal(require('./package.json').version,'1.101.63')
assert.equal(config.braveVersion,config.ignorePatchVersionNumber?'1.101.0':'1.101.63')
if(action==='probe'||action==='hooks')assert.equal(config.outputDir.toLowerCase(),resolve(src,'out',output).toLowerCase())
console.log('Brave',config.braveVersion,'output',resolve(src,'out',output),'targets',config.buildTargets)
if(action==='probe') process.exit(0)
assert(existsSync(resolve(src,'../.gclient_entries')),'gclient sync incomplete')
if(action!=='khas')git(brave,'diff','--exit-code','--quiet','HEAD','--')
if(action==='hooks'){
  await util.applyPatches()
  util.runGclient(['runhooks'])
  writeSisoRc()
}else{
  if(action==='khas')git(brave,'apply','--check','--reverse',resolve(import.meta.dirname,'khas.patch'))
  await build('Component',options)
}



