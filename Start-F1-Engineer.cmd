@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" goto portable
where node >nul 2>&1
if errorlevel 1 (
  echo Instala Node.js 22 ou posterior e volta a abrir o F1 Engineer.
  pause
  exit /b 1
)
if not exist "node_modules\lucide-static\icons" (
  call npm.cmd ci --no-audit --no-fund
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
node.exe scripts\launch-windows.mjs %*
if errorlevel 1 goto failed
exit /b 0
:portable
"%~dp0runtime\node.exe" "%~dp0scripts\launch-windows.mjs" %*
if errorlevel 1 goto failed
exit /b 0
:failed
pause
exit /b 1
