@echo off
rem Pixel HQ in the browser: runs the office server in this window and opens it.
rem Code changes restart the server; UI changes reload the page. Close this window to stop.
title Pixel HQ server
cd /d "%~dp0"
echo.
echo   Pixel HQ server  -  http://127.0.0.1:8792/
echo   Close this window to stop it.
echo.
node --watch-path=src/office src/office/serve.js --port 8792 --dev --open
echo.
echo The server stopped.
pause
