$ErrorActionPreference='Stop'
$base='D:\KHASBuild\sdk'
$ver='10.0.28000.2270'
$env:DOTNET_CLI_TELEMETRY_OPTOUT='1'
$env:DOTNET_CLI_HOME=Join-Path $base 'cli'
New-Item -ItemType Directory -Force -Path $base | Out-Null
foreach($name in 'microsoft.windows.sdk.cpp','microsoft.windows.sdk.cpp.x64','microsoft.windows.sdk.cpp.x86'){
 $file=Join-Path $base "$name.$ver.nupkg"
 $url="https://api.nuget.org/v3-flatcontainer/$name/$ver/$name.$ver.nupkg"
 if(!(Test-Path $file)){
   Invoke-WebRequest $url -OutFile "$file.part"
   Move-Item -LiteralPath "$file.part" -Destination $file
 }
 dotnet nuget verify $file --all
 if($LASTEXITCODE){throw "Package verification failed $name"}
 Get-FileHash $file
 $target=Join-Path $base $name
 if(!(Test-Path $target)){
    [IO.Compression.ZipFile]::ExtractToDirectory($file,$target)
 }
}
