@echo off
remn H item: optional one-file exe via Windows built-in IExpress (uses system Node; for offline lab use the zip + runtime folder instead).
remn If you need a fully self-contained exe, put node.exe under runtime first, then run this as admin once.
cd /d "%~dp0"
if not exist build mkdir build
copy /y iexpress_sed.txt polecalc.sed >nul
iexpress /N /Q polecalc.sed
if exist PoleCalc-Local.exe (echo OK: PoleCalc-Local.exe & exit /b 0)
echo IExpress not available or sed template missing.
exit /b 1
