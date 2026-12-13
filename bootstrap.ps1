# Run from the repository root using PowerShell 7.
param([switch]$AcceptNonCommercialWeights)
$ErrorActionPreference = 'Stop'
if (!$AcceptNonCommercialWeights) { throw 'Review licenses/WEIGHTS_LICENSE.md first. Use -AcceptNonCommercialWeights only for eligible use.' }
Set-Location $PSScriptRoot
npm.cmd ci --ignore-scripts
if ($LASTEXITCODE) { throw 'Lab dependencies failed' }
npm.cmd ci --prefix toolchain --ignore-scripts
if ($LASTEXITCODE) { throw 'Build tools failed' }
foreach ($asset in @(
  @('flyhigh-v0.21.0-windows-x86_64.zip','f3bf5bf43e4c916ecb03a653fb51a0572dd80aa1194a35b45b731da2c383baff'),
  @('flyhigh-v0.21.0-web.tar.gz','8997a4df21a38ea2a450fe5240b63c01af15358939d91e039e214ff6bd123f66')
)) {
  $file=$asset[0]
  if (!(Test-Path -LiteralPath $file)) { Invoke-WebRequest "https://github.com/getflyhigh/flyhigh-engine/releases/download/v0.21.0/$file" -OutFile $file }
  if ((Get-FileHash -LiteralPath $file).Hash -ne $asset[1]) { throw "Hash mismatch for $file" }
  tar.exe -xf $file
  if ($LASTEXITCODE) { throw "Extraction failed for $file" }
}
if (!(Test-Path flyhigh)) { git clone --depth 1 --branch v0.21.0 https://github.com/getflyhigh/flyhigh-engine.git flyhigh }
if ((git -C flyhigh rev-parse HEAD) -ne '94c4bb0f1ae768163b14fdf9dd8888839538cc99') { throw 'Unexpected FlyHigh revision' }
python benchmark.py
if ($LASTEXITCODE) { throw 'Video fixture generation failed' }
Write-Output 'Fixtures ready. See BUILD.md for the native build.'
