@echo off
setlocal DisableDelayedExpansion
pushd "%~dp0" || exit /b 1
if not exist "runtime\node\node.exe" goto bootstrap
if /i "%~1"=="-PrepareOnly" goto prepare
if not defined MF_OPEN_BROWSER set "MF_OPEN_BROWSER=1"
"runtime\node\node.exe" "server.mjs"
if not errorlevel 1 exit /b 0
echo Launch failed. Extract the entire Windows x64 ZIP. See START.txt for help.
pause
exit /b 1
:prepare
"runtime\node\node.exe" -e "process.exit(Number(process.versions.node.split('.')[0])>=18 ? 0 : 1)"
exit /b %errorlevel%
:bootstrap
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" (
  where powershell.exe >nul 2>nul
  if errorlevel 1 (
    echo Windows PowerShell was not found. Cannot start the launcher.
    pause
    exit /b 1
  )
  set "PS_EXE=powershell.exe"
)
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch.ps1" %*
exit /b %errorlevel%
