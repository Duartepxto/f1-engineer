@echo off
cd /d "%~dp0"
if not exist "runtime\node.exe" goto source
if not defined F1_INSTALL_ROOT set "F1_INSTALL_ROOT=%LOCALAPPDATA%\F1Engineer"
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Install-Voice.ps1" -TargetRoot "%F1_INSTALL_ROOT%\data"
goto finished
:source
powershell.exe -NoProfile -ExecutionPolicy RemoteSigned -File "%~dp0Install-Voice.ps1"
:finished
pause
