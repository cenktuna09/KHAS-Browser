@echo off
rem Process-local setup for Chromium setup_toolchain.py.
rem Uses the installed VS compiler and the verified local Windows SDK.
if /I "%~1"=="amd64" (set "KCPU=x64") else if /I "%~1"=="amd64_x86" (set "KCPU=x86") else (exit /b 2)
set "KSDK=D:\KHASBuild\sdk\flat\Windows Kits\10"
set "KVER=10.0.28000.0"
set "KVC=D:\KHASBuild\sdk\flat\vs\VC\Tools\MSVC\14.44.35207"
if not exist "%KSDK%\Include\%KVER%\um\Windows.h" exit /b 3
if not exist "%KSDK%\Lib\%KVER%\um\%KCPU%\kernel32.lib" exit /b 4
if not exist "%KVC%\bin\Hostx64\%KCPU%\cl.exe" exit /b 5
set "INCLUDE=%KVC%\include;%KVC%\atlmfc\include;%KSDK%\Include\%KVER%\ucrt;%KSDK%\Include\%KVER%\shared;%KSDK%\Include\%KVER%\um;%KSDK%\Include\%KVER%\winrt;%KSDK%\Include\%KVER%\cppwinrt"
set "LIB=%KVC%\lib\%KCPU%;%KVC%\atlmfc\lib\%KCPU%;%KSDK%\Lib\%KVER%\ucrt\%KCPU%;%KSDK%\Lib\%KVER%\um\%KCPU%"
set "PATH=%KVC%\bin\Hostx64\%KCPU%;%KVC%\bin\Hostx64\x64;%KSDK%\bin\%KVER%\x64;%PATH%"
set "WINDOWSSDKDIR=%KSDK%\"
set "WindowsSDKVersion=%KVER%\"
exit /b 0

