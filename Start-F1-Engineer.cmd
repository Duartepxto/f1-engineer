@echo off
setlocal
cd /d "%~dp0"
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
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\Open-Engineer.ps1"
if errorlevel 1 pause
