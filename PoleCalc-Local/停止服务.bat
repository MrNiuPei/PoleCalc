@echo off
chcp 65001 >nul
cd /d "%~dp0"
set NODEBIN=
if exist "runtime\node.exe" set NODEBIN=runtime\node.exe
if not defined NODEBIN set NODEBIN=node
"%NODEBIN%" app\cli\pole.js shutdown
