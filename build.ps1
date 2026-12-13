param([switch]$Khas)
$ErrorActionPreference='Stop'
$base='D:\KHASBuild\src'
$core="$base\brave"
$patch=Join-Path $PSScriptRoot 'khas.patch'
$package=Join-Path $PSScriptRoot 'flyhigh-v0.21.0-windows-x86_64'
$stage=if($Khas){'khas'}else{'baseline'}
$folder=if($Khas){'KHAS'}else{'Component'}
$dest="$base\out\$folder"
if($Khas){
  $proof=Get-Content "$PSScriptRoot\results\smoke-Baseline.json" -Raw | ConvertFrom-Json
  if($proof.kind -ne 'Baseline' -or $proof.path -ne "$base\out\Baseline\brave.exe" -or $proof.sha256 -ne (Get-FileHash -LiteralPath "$base\out\Baseline\brave.exe").Hash){throw 'Clean browser has not passed its smoke check'}
  git -C $core apply --check --reverse $patch 2>$null
  if($LASTEXITCODE){
    git -C $core diff --exit-code --quiet HEAD
    if($LASTEXITCODE){throw 'Review unexpected source changes before applying KHAS'}
    git -C $core apply --check $patch
    if($LASTEXITCODE){throw 'Patch validation failed'}
    git -C $core apply $patch
    if($LASTEXITCODE){throw 'Patch failed'}
  }
}
& "$PSScriptRoot\local-build.ps1" $stage
if($Khas){& "$PSScriptRoot\package-browser.ps1" KHAS}
if(!(Test-Path -LiteralPath "$dest\brave.exe")){throw 'Missing brave.exe'}
if($Khas){
  New-Item "$dest\khas\models" -ItemType Directory -Force | Out-Null
  foreach($path in 'lib\flyhigh.dll','lib\dxcompiler.dll','lib\dxil.dll','LICENSE','NOTICE','LICENSE-dxcompiler.txt','LICENSE-dxil.txt','models\graph.json','models\flyhighfg.json','models\flyhighfg.bin','models\models.json','models\WEIGHTS_LICENSE.md'){
    $to=Join-Path "$dest\khas" ($path -replace '^lib\\','')
    Copy-Item -LiteralPath "$package\$path" -Destination $to -Force
    if((Get-FileHash -LiteralPath $to).Hash -ne (Get-FileHash -LiteralPath "$package\$path").Hash){throw "Hash mismatch $path"}
  }
}
Get-FileHash -LiteralPath "$dest\brave.exe"
