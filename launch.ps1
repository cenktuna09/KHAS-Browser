param([switch]$Baseline)
$ErrorActionPreference='Stop'
$name=if($Baseline){'Baseline'}else{'KHAS'}
$exe="D:\KHASBuild\src\out\$name\brave.exe"
if(!(Test-Path -LiteralPath $exe)){throw "Missing build: $exe"}
if(!$Baseline -and !(Test-Path 'D:\KHASBuild\src\out\KHAS\khas\flyhigh.dll')){throw 'Missing engine package'}
$profile=Join-Path $PSScriptRoot "profiles\$name"
New-Item -ItemType Directory -Path $profile -Force | Out-Null
if((Get-Item $profile).Attributes -band [IO.FileAttributes]::ReparsePoint){throw 'Unexpected profile link'}
& $exe "--user-data-dir=$profile" --no-first-run --no-default-browser-check 'http://127.0.0.1:8765/video.html'
