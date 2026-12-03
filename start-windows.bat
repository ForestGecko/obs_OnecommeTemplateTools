@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js LTS is required. Install from https://nodejs.org/ and try again.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:18765/ in Chrome or Edge after the server starts.
node server.js
pause
