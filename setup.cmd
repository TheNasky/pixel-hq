@echo off
rem First-time setup on a new PC: installs, then starts the app (it makes its own shortcuts).
cd /d "%~dp0"
call npm install --no-audit --no-fund || (echo npm install failed & pause & exit /b 1)
start "" "%~dp0node_modules\electron\dist\electron.exe" "%~dp0."
