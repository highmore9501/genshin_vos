@echo off
setlocal EnableExtensions
cd /d "%~dp0"
if exist "C:\Program Files\ffmpeg\bin\ffmpeg.exe" set "PATH=C:\Program Files\ffmpeg\bin;%PATH%"
if exist "C:\tools\ffmpeg\bin\ffmpeg.exe" set "PATH=C:\tools\ffmpeg\bin;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo [error] Node.js not found. Install Node 22 or newer.
  goto END
)

if not exist "node_modules" (
  echo [setup] installing dependencies...
  call pnpm install
  if errorlevel 1 (
    echo [error] pnpm install failed.
    goto END
  )
)

if not exist "assets\fonts\HYWenHei-Extended.ttf" (
  echo [error] assets\fonts\HYWenHei-Extended.ttf is missing.
  goto END
)

echo [1/2] building chart from midi...
call node src\build-chart.mjs
if errorlevel 1 goto END

echo.
echo [2/2] rendering video...
call node src\render.mjs
if errorlevel 1 goto END

echo.
echo [done] see out\ folder.
goto END

:END
if not defined KR_NO_PAUSE pause
endlocal
