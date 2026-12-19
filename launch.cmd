@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js LTS, then retry.
  pause
  exit /b 1
)
echo Starting Modern Frontline...
echo Open http://localhost:8080 in Chrome or Edge.
echo Keep this window open while playing. Press Ctrl+C to stop.
node server.mjs
pause
