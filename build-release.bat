@echo off
title RetroFrame Build
cd /d "%~dp0"

:: Check if pnpm is available
where pnpm >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: pnpm not found.
    pause
    exit /b 1
)

echo Building RetroFrame for production...
echo.
echo Step 1: Installing dependencies...
call pnpm install
if %errorlevel% neq 0 (
    echo ERROR: Failed to install dependencies.
    pause
    exit /b 1
)

echo.
echo Step 2: Building frontend...
call pnpm build
if %errorlevel% neq 0 (
    echo ERROR: Frontend build failed.
    pause
    exit /b 1
)

echo.
echo Step 3: Building Tauri app...
call pnpm tauri build
if %errorlevel% neq 0 (
    echo ERROR: Tauri build failed.
    pause
    exit /b 1
)

echo.
echo ========================================
echo Build complete!
echo.
echo Installers are in:
echo   src-tauri\target\release\bundle\
echo.
echo Files:
echo   - RetroFrame_1.0.0_x64-setup.exe (NSIS installer)
echo   - RetroFrame_1.0.0_x64_en-US.msi (MSI installer)
echo ========================================
pause
