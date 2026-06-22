@echo off
title RetroFrame Dev Server
cd /d "%~dp0"

:: Check if pnpm is available
where pnpm >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: pnpm not found. Please install pnpm first.
    echo Run: npm install -g pnpm
    pause
    exit /b 1
)

:: Check if Rust is available
where cargo >nul 2>nul
if %errorlevel% neq 0 (
    echo ERROR: Rust/Cargo not found. Please install Rust first.
    echo Visit: https://rustup.rs/
    pause
    exit /b 1
)

echo Starting RetroFrame...
echo.
pnpm tauri dev
pause
