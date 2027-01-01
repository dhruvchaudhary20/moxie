@echo off
title Moxie - Phone (Expo Go) Launcher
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

node scripts\set-env-url.mjs phone
if errorlevel 1 (
  pause
  exit /b 1
)

echo.
echo Starting Moxie backend in a separate window...
start "Moxie Backend" /D "%~dp0" cmd /k "npm.cmd run server"

timeout /t 2 /nobreak >nul

echo.
echo Make sure your phone and PC are on the SAME Wi-Fi network.
echo Scan the QR code below using Expo Go (SDK 58 compatible).
echo (If your phone cannot connect, allow port 8081 in Windows Firewall on Private Wi-Fi.)
echo Close the "Moxie Backend" window when you are done.
echo.
call npm.cmd start
pause
