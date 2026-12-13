param([ValidateSet('probe','hooks','baseline','khas')][string]$Stage='probe')
$ErrorActionPreference='Stop'
$env:DEPOT_TOOLS_WIN_TOOLCHAIN='0'
$env:GYP_MSVS_OVERRIDE_PATH='D:\KHASBuild\sdk\flat\vs'
$env:GYP_MSVS_VERSION='2022'
$env:WINDOWSSDKDIR='D:\KHASBuild\sdk\flat\Windows Kits\10'
if(!(Test-Path -LiteralPath (Join-Path $env:WINDOWSSDKDIR 'Include\10.0.28000.0\um\Windows.h'))){throw 'Run configure-sdk.ps1 first'}
$env:PATH="$PSScriptRoot\toolchain\node_modules\node-win-x64\bin;$PSScriptRoot\toolchain\node_modules\.bin;D:\KHASBuild\depot_tools;$env:PATH"
node "$PSScriptRoot\local-build.mjs" $Stage
if($LASTEXITCODE){throw "Local build $Stage failed"}

