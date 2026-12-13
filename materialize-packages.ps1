$ErrorActionPreference='Stop'
$modules='D:\KHASBuild\src\brave\node_modules'
foreach($name in '@brave\nala','webpack','@brave\wallet-standard-brave','bignumber.js','@solana\web3.js'){
  $package=Join-Path $modules $name
  $saved=$package+'.khas-junction'
  if(!(Test-Path -LiteralPath $saved)){
    $item=Get-Item -LiteralPath $package
    if($item.LinkType -ne 'Junction' -or !$item.Target.StartsWith("$modules\.pnpm\")){throw "Unexpected package link $package"}
    Rename-Item -LiteralPath $package -NewName ($item.Name+'.khas-junction')
  }
  $source=(Get-Item -LiteralPath $saved).Target
  if(!$source.StartsWith("$modules\.pnpm\") -or !$source.EndsWith("\node_modules\$name")){throw "Unexpected package source $source"}
  if((Test-Path -LiteralPath $package) -and (Get-Item -LiteralPath $package).LinkType){throw "Unexpected destination $package"}
  robocopy.exe $source $package /E /XJ /MT:6 /R:1 /W:1 /NJH /NJS /NP /NFL /NDL
  if($LASTEXITCODE -ge 8){throw "Copy failed $source"}
  $deps=$source.Substring(0,$source.Length-$name.Length-1)
  $meta=Get-Content "$source\package.json" -Raw | ConvertFrom-Json
  foreach($field in 'dependencies','peerDependencies','optionalDependencies'){
    foreach($dep in $meta.$field.PSObject.Properties.Name){
      if(!$dep){continue}
      $from=Join-Path $deps $dep
      $to=Join-Path "$package\node_modules" $dep
      if(!(Test-Path -LiteralPath $from) -or (Test-Path -LiteralPath $to)){continue}
      $target=(Get-Item -LiteralPath $from).Target
      if(!$target){$target=$from}
      if(!$target.StartsWith("$modules\.pnpm\")){throw "Unexpected dependency $dep"}
      New-Item -ItemType Directory -Path (Split-Path -Parent $to) -Force | Out-Null
      New-Item -ItemType Junction -Path $to -Target $target | Out-Null
    }
  }
  Write-Output "$name $($meta.version)"
}

