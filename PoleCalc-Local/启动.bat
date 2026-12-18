@echo off
setlocal
cd /d "%~dp0"
set NODEBIN=
if exist "runtime\node.exe" set NODEBIN=runtime\node.exe
if not defined NODEBIN (
  where node >nul 2>nul && set NODEBIN=node
)
if not defined NODEBIN (
  echo [ERROR] Node runtime not found. Node 22.5+ is required.
  echo Put node.exe into the runtime folder, or add Node to PATH.
  pause
  exit /b 1
)
rem start server: minimized console IS the service (close it to stop)
start "PoleCalc-Local server - close this window to stop" /min "%NODEBIN%" app\server\main.js
rem wait until ready, then open default browser automatically (no clicks)
start "" /min "%NODEBIN%" app\cli\pole.js openbrowser
exit /b 0
