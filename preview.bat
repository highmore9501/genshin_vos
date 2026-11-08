@echo off
setlocal EnableExtensions
cd /d "%~dp0"
if "%~1"=="" (
  node src\preview.mjs --times 10,30,45,60,105,130
) else (
  node src\preview.mjs --times %*
)
if not defined KR_NO_PAUSE pause
endlocal
