@echo off
setlocal
set "PATH=%~dp0.runtime\node-v24.24.0-win-x64;%PATH%"
cd /d "%~dp0"
call "%~dp0node_modules\.bin\dsh.cmd" web %*
endlocal
