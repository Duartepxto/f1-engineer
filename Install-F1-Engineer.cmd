@echo off
setlocal
cd /d "%~dp0"
if not exist "runtime\node.exe" (
  echo Extrai todos os ficheiros do pacote Windows do F1 Engineer.
  pause
  exit /b 1
)
"%~dp0runtime\node.exe" "%~dp0scripts\install-windows.mjs" %*
if errorlevel 1 goto failed
if "%~1"=="" pause
exit /b 0
:failed
pause
exit /b 1
