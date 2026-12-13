# Windows x64 research build

Use PowerShell 7, Git with long-path support, Python 3.12 with NumPy and Pillow, FFmpeg with VP9, .NET SDK, Node.js 24 with npm, VS 2022 Community with MSVC 14.44.35207 and ATL/MFC. Allow several hundred GB for Chromium. The scripts use D:\KHASBuild and assume the default Visual Studio location. Use fresh directories without spaces. Never point these scripts at an existing personal browser tree.

## Prepare the lab

Clone this repository and run commands at its root. Review [weight terms](licenses/WEIGHTS_LICENSE.md) first. The following opt-in downloads third-party code and weights, verifies archive hashes and generates synthetic clips. It requires a compatible Windows GPU. It does not compile Chromium.

```powershell
python -m pip install numpy pillow
.\bootstrap.ps1 -AcceptNonCommercialWeights
```

For a standalone test run node lab.mjs and visit http://127.0.0.1:8765/ in a WebGPU browser. Stop it with Ctrl+C before running other lab commands. The headless lab tests require installed Google Chrome.

## Prepare native sources once

The build uses Brave Core v1.101.63 with Chromium 159.0.8154.59. Developer builds display 1.101.0. Checkout with LF line endings. Git fetches can be large. Stop on any failure.

```powershell
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
$base='D:\KHASBuild'
New-Item -ItemType Directory $base
git clone -c core.autocrlf=false https://chromium.googlesource.com/chromium/tools/depot_tools.git "$base\depot_tools"
git -C "$base\depot_tools" checkout 6f354aad03b5f78cb9377016f86bf928abbaa80c
$env:DEPOT_TOOLS_UPDATE='0'
git init "$base\src"
git -C "$base\src" config core.autocrlf false
git -C "$base\src" remote add origin https://chromium.googlesource.com/chromium/src.git
git -C "$base\src" fetch --depth 1 origin feb46ee808abee961e9321277b70b55697d3f8ad
git -C "$base\src" checkout --detach FETCH_HEAD
git clone -c core.autocrlf=false --depth 1 --branch v1.101.63 https://github.com/brave/brave-core.git "$base\src\brave"
git clone -c core.autocrlf=false --depth 1 --branch v1.101.63 https://github.com/brave/brave-core.git fork
git -C fork switch -c khas/windows-x64
git -C fork apply "$PWD\khas.patch"
$env:PATH="$PWD\toolchain\node_modules\node-win-x64\bin;$PWD\toolchain\node_modules\.bin;$base\depot_tools;$env:PATH"
$PSNativeCommandUseErrorActionPreference=$false
.\get-sdk.ps1
.\configure-sdk.ps1
.\fetch-deps.ps1
Push-Location "$base\src\brave"
pnpm.cmd fetch --frozen-lockfile
pnpm.cmd install --offline --frozen-lockfile --ignore-scripts
Pop-Location
.\local-build.ps1 probe
.\local-build.ps1 hooks
.\materialize-packages.ps1
```

The dependency script checks both pinned Git revisions. The local driver uses Brave build libraries, Node 26.13.1, pnpm 11.28.11 and a project-local Windows SDK 10.0.28000.2270. This machine-specific recipe was assembled from the working development tree. A clean build on another machine remains unverified.

## Baseline, patch and launch

```powershell
.\build.ps1
.\package-browser.ps1 Baseline
node native-smoke.mjs Baseline
.\build.ps1 -Khas
node native-smoke.mjs KHAS
.\KHAS.cmd
```

The baseline snapshot is created once. Subsequent builds reuse Component objects. Close KHAS before rebuilding. The launcher runs D:\KHASBuild\src\out\KHAS\brave.exe with a dedicated profile. Its loopback server can remain running after exit.

## Integration checks

```powershell
node start.mjs --lab-only
node native-smoke.mjs KHAS --panel
node native-smoke.mjs KHAS --panel --game
node native-smoke.mjs KHAS --panel --guard
node native-smoke.mjs KHAS --panel --fallback
node native-smoke.mjs KHAS --panel --youtube
```

The fallback test requires a Component directory without the packaged FlyHigh library. The last test contacts YouTube and depends on network, consent screens and player layout. Do not publish raw test directories.

To regenerate the patch, start with a clean pinned fork on branch khas/windows-x64, run python integrate.py, then git -C fork add -N browser/ui/webui/ai_chat/khas and git -C fork diff --binary --output=../khas.patch. Verify against a clean pinned checkout before distribution.
