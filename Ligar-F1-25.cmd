@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0runtime\node.exe" goto portable
if not defined F1_INSTALL_ROOT set "F1_INSTALL_ROOT=%LOCALAPPDATA%\F1Engineer"
if exist "%F1_INSTALL_ROOT%\releases\0.2.1\runtime\node.exe" (
  set "F1_CONFIG_NODE=%F1_INSTALL_ROOT%\releases\0.2.1\runtime\node.exe"
  goto installed
)
if exist "%F1_INSTALL_ROOT%\releases\0.2.0\runtime\node.exe" (
  set "F1_CONFIG_NODE=%F1_INSTALL_ROOT%\releases\0.2.0\runtime\node.exe"
  goto installed
)
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Instala primeiro o F1 Engineer e volta a abrir esta correcao.
  goto failed
)
node.exe "%~dp0scripts\configure-f1.mjs" %*
goto done
:portable
"%~dp0runtime\node.exe" "%~dp0scripts\configure-f1.mjs" %*
goto done
:installed
set "F1_CONFIG_INSTALLED=1"
"%F1_CONFIG_NODE%" "%~dp0scripts\configure-f1.mjs" %*
:done
if errorlevel 1 goto failed
if "%~1"=="" pause
exit /b 0
:failed
pause
exit /b 1
