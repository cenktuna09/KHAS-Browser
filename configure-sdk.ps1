$ErrorActionPreference='Stop'
$root='D:\KHASBuild\sdk'
$kits="$root\flat\Windows Kits\10"
$localVs="$root\flat\vs"
$systemVs='C:\Program Files\Microsoft Visual Studio\2022\Community'
$ver='10.0.28000.0'
function Copy-KhasSdkTree([string]$Destination,[string]$Source) {
  if(!(Test-Path -LiteralPath $Source -PathType Container)){throw "Missing $Source"}
  if((Test-Path -LiteralPath $Destination) -and (Get-Item -LiteralPath $Destination).LinkType){throw "Unexpected link $Destination"}
  robocopy.exe $Source $Destination /E /XJ /MT:8 /R:1 /W:1 /NJH /NJS /NP /NFL /NDL
  if($LASTEXITCODE -ge 8){throw "Copy failed $Source"}
}
foreach($name in 'Include','bin','Redist','References','UnionMetadata'){
  Copy-KhasSdkTree "$kits\$name" "$root\microsoft.windows.sdk.cpp\c\$name"
}
foreach($cpu in 'x64','x86'){
  foreach($part in 'um','ucrt'){
    Copy-KhasSdkTree "$kits\Lib\$ver\$part\$cpu" "$root\microsoft.windows.sdk.cpp.$cpu\c\$part\$cpu"
  }
}
foreach($name in 'VC\Tools\MSVC\14.44.35207','VC\Redist\MSVC\14.44.35112','DIA SDK'){
  Copy-KhasSdkTree "$localVs\$name" "$systemVs\$name"
}
Copy-KhasSdkTree "$kits\Debuggers" 'C:\Program Files (x86)\Windows Kits\10\Debuggers'
Copy-Item -LiteralPath "$PSScriptRoot\vcvarsall.bat" -Destination "$localVs\VC\vcvarsall.bat"
$env:WINDOWSSDKDIR=$kits
$env:GYP_MSVS_OVERRIDE_PATH=$localVs
$env:GYP_MSVS_VERSION='2022'
$env:DEPOT_TOOLS_WIN_TOOLCHAIN='0'
Push-Location D:\KHASBuild\src
try {
python D:\KHASBuild\src\build\vs_toolchain.py get_toolchain_dir
if($LASTEXITCODE){throw 'VS discovery failed'}
foreach($cpu in 'x64','x86'){
  $result=python D:\KHASBuild\src\build\toolchain\win\setup_toolchain.py $localVs $kits 'C:\Windows\System32' win $cpu none
  if($LASTEXITCODE){throw "Toolchain setup failed for $cpu"}
  $result | Select-String '^msvc_dir|^windows_kits_dir|^vc_bin_dir' | ForEach-Object {$_.Line}
  if(!($result -match 'msvc_dir = .*MSVC')){throw "MSVC selection failed for $cpu"}
  if(!($result -match 'windows_kits_dir = .*28000')){throw "SDK selection failed for $cpu"}
}



} finally { Pop-Location }
