@echo off
setlocal
title Moxie - Local Standalone Android APK Builder (Option B)
cd /d "%~dp0"

echo ========================================================
echo   Moxie Standalone Android APK Builder (Local / Option B)
echo ========================================================
echo.

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js was not found in PATH. Install Node.js 22.17+ first.
  pause
  exit /b 1
)

where java >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Java JDK 17 was not found in PATH.
  echo Install Android Studio ^(includes JDK 17 + Android SDK^) or Temurin JDK 17,
  echo then re-open this script.
  pause
  exit /b 1
)

if "%ANDROID_HOME%"=="" (
  if exist "%LOCALAPPDATA%\Android\Sdk" (
    set "ANDROID_HOME=%LOCALAPPDATA%\Android\Sdk"
  ) else (
    echo [ERROR] Android SDK was not found.
    echo Install Android Studio and open SDK Manager once so the SDK downloads to:
    echo   %LOCALAPPDATA%\Android\Sdk
    pause
    exit /b 1
  )
)

echo Using ANDROID_HOME=%ANDROID_HOME%
echo.

set "DEFAULT_API_URL=https://moxie-api-otep.onrender.com"
set /p "API_URL=Backend URL [Enter=%DEFAULT_API_URL%, type 'offline' for none]: "
set "RESTORE_ENV_LOCAL=0"
if "%API_URL%"=="" set "API_URL=%DEFAULT_API_URL%"
if /I not "%API_URL%"=="offline" (
  echo Setting EXPO_PUBLIC_API_URL=%API_URL%
  set "EXPO_PUBLIC_API_URL=%API_URL%"
) else (
  echo Building offline-only APK ^(all wellness, ML, activities, playlists & noises work; Community shows Local Mode^).
  set "EXPO_PUBLIC_API_URL="
  if exist ".env.local" (
    echo Temporarily moving .env.local aside so localhost:8081 is not baked into the release APK...
    ren ".env.local" ".env.local.bak-apk"
    set "RESTORE_ENV_LOCAL=1"
  )
)
echo.

if not exist "node_modules" (
  echo Installing npm dependencies...
  call npm.cmd install
  if errorlevel 1 (
    if "%RESTORE_ENV_LOCAL%"=="1" ren ".env.local.bak-apk" ".env.local"
    pause
    exit /b 1
  )
)

if not exist "android" (
  echo Generating native Android project with expo prebuild...
  call npx.cmd expo prebuild --platform android
  if errorlevel 1 (
    if "%RESTORE_ENV_LOCAL%"=="1" ren ".env.local.bak-apk" ".env.local"
    pause
    exit /b 1
  )
)

echo Building release APK ^(first build takes several minutes^)...
pushd android
call gradlew.bat assembleRelease
set "BUILD_EXIT=%ERRORLEVEL%"
popd

if "%RESTORE_ENV_LOCAL%"=="1" ren ".env.local.bak-apk" ".env.local"

if not "%BUILD_EXIT%"=="0" (
  echo.
  echo [ERROR] APK build failed. Scroll up for the Gradle error.
  pause
  exit /b 1
)

echo.
echo ========================================================
echo   SUCCESS! Your standalone APK is ready at:
echo   android\app\build\outputs\apk\release\app-release.apk
echo ========================================================
echo.
echo Tip: Do NOT push the large .apk directly into git.
echo Upload it to GitHub Releases ^(free up to 2 GB^) and share that link.
echo.
pause
