@echo off
cd /d "%~dp0"
"toolchain\node_modules\node-win-x64\bin\node.exe" start.mjs
if errorlevel 1 pause
