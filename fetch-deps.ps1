$ErrorActionPreference="Stop"
$root='D:\KHASBuild'
$env:PATH="$root\depot_tools;$env:PATH"
$env:DEPOT_TOOLS_WIN_TOOLCHAIN='0'
Push-Location $root
try {
if((git -C src rev-parse HEAD) -ne 'feb46ee808abee961e9321277b70b55697d3f8ad'){throw 'Chromium checkout incomplete'}
if((git -C src/brave rev-parse HEAD) -ne 'c144fb58e523f3bc40fc4c79ab9b306fc0416063'){throw 'Unexpected Brave version'}
if(!(Test-Path .gclient)){
@"
solutions = [
 {"name":"src","url":"https://chromium.googlesource.com/chromium/src.git","managed":False,
  "custom_deps":{"src/testing/libfuzzer/fuzzers/wasm_corpus":None,"src/third_party/chromium-variations":None},
  "custom_vars":{"checkout_clang_coverage_tools":True,"checkout_clangd":True}},
 {"name":"src/brave","url":"https://github.com/brave/brave-core.git","managed":False}
]
target_os = ["win"]
target_cpu = ["x64"]
"@ | Set-Content -Encoding ascii .gclient
}
gclient.bat sync --nohooks --no-history --jobs 6
if($LASTEXITCODE){throw 'gclient sync'}
Write-Output 'Dependency sync succeeded'
} finally { Pop-Location }
