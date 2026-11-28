@echo off
setlocal
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0scripts\Configure-F1.ps1" %*
if errorlevel 1 goto failed
if "%~1"=="" pause
exit /b 0
:failed
pause
exit /b 1
