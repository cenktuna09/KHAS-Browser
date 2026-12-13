@echo off
setlocal
cd /d "%~dp0"
if /i "%~1"=="local" (
  call D:\KHASBuild\sdk\flat\vs\VC\vcvarsall.bat amd64 10.0.28000.0 || exit /b 1
) else (
  call "C:\Program Files\Microsoft Visual Studio\2022\Community\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64 || exit /b 1
)
if not exist out mkdir out
set "COMPILER=cl"
if /i "%~2"=="chromium" set "COMPILER=D:\KHASBuild\src\third_party\llvm-build\Release+Asserts\bin\clang-cl.exe"
"%COMPILER%" /nologo /utf-8 /std:c++20 /EHsc /O2 /I flyhigh-v0.21.0-windows-x86_64\include /Foout\ /Feout\khas-engine-test.exe native\engine.cc native\test.cc || exit /b 1
python -c "from PIL import Image; from pathlib import Path; [Path('out/'+n+'.rgba').write_bytes(Image.open('results/reference/'+str(i)+'.png').convert('RGBA').tobytes()) for n,i in [('a',0),('b',2)]]" || exit /b 1
out\khas-engine-test.exe || exit /b 1
python -c "from quality_check import verify; verify()"



