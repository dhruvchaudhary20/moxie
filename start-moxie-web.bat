@echo off
title Moxie - Web Launcher
cd /d "%~dp0"

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found in PATH. Install Node.js 22.17 or newer first.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Installing dependencies for the first time...
  call npm.cmd install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

node scripts\set-env-url.mjs web
if errorlevel 1 (
  pause
  exit /b 1
)

echo.
echo Starting Moxie backend in a separate window...
start "Moxie Backend" /D "%~dp0" cmd /k "npm.cmd run server"

timeout /t 2 /nobreak >nul

echo Starting Moxie Web at http://localhost:8081 ...
echo Close the "Moxie Backend" window when you are done.
echo.
call npm.cmd run web
pause
