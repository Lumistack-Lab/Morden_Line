@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ==========================================
echo 现代战线 - 正在检查游戏运行环境...
echo ==========================================
set "PS_EXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS_EXE%" set "PS_EXE=powershell.exe"
"%PS_EXE%" -NoProfile -ExecutionPolicy Bypass -File "%~dp0ensure-node.ps1"
if errorlevel 1 (
  echo.
  echo 运行环境准备失败。请检查网络连接和当前文件夹的写入权限，然后重试。
  pause
  exit /b 1
)

if exist "%~dp0runtime\node\node.exe" (
  set "NODE_EXE=%~dp0runtime\node\node.exe"
) else (
  for /f "delims=" %%N in ('where node 2^>nul') do set "NODE_EXE=%%N"
)
if not defined NODE_EXE (
  echo 找不到 Node.js，无法启动游戏。
  pause
  exit /b 1
)

set "MF_OPEN_BROWSER=1"
echo 正在启动游戏服务器。服务器就绪后会自动打开浏览器。
echo 保持此窗口开启以进行游戏；结束时按 Ctrl+C。
echo ==========================================
"%NODE_EXE%" server.mjs
if errorlevel 1 (
  echo.
  echo 游戏服务器未能正常启动。请查看上方错误信息。
)
pause
