param([ValidateSet('Baseline','KHAS')][string]$Name)
$ErrorActionPreference='Stop'
$src='D:\KHASBuild\src\out\Component'
$dest=Join-Path (Split-Path -Parent $src) $Name
if(!(Test-Path "$src\brave.exe")){throw 'No browser to package'}
if(Test-Path $dest){
 if((Get-Item -LiteralPath $dest).LinkType){throw 'Unexpected link'}
 if($Name -eq 'Baseline'){throw 'Existing baseline snapshot is immutable'}
}
New-Item -ItemType Directory -Path $dest -Force | Out-Null
robocopy.exe $src $dest *.exe *.dll *.pak *.bin *.dat *.json *.manifest *.sig /XJ /MT:6 /R:1 /W:1 /NP /NFL /NDL /NJH /NJS
if($LASTEXITCODE -ge 8){throw 'Application copy failed'}
foreach($dir in 'angledata','hyphen-data','IwaKeyDistribution','locales','MEIPreload','resources'){
 if(!(Test-Path -LiteralPath "$src\$dir")){continue}
 robocopy.exe "$src\$dir" "$dest\$dir" /E /XJ /MT:6 /R:1 /W:1 /NP /NFL /NDL /NJH /NJS
 if($LASTEXITCODE -ge 8){throw "Resource copy failed $dir"}
}
if((Get-FileHash "$dest\brave.exe").Hash -ne (Get-FileHash "$src\brave.exe").Hash){throw 'Executable hash mismatch'}
Write-Output "$dest\brave.exe"
