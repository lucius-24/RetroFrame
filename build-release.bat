@echo off
title RetroFrame Build
cd /d "%~dp0"
echo Building RetroFrame for production...
echo.
pnpm tauri build
echo.
echo Build complete! Check src-tauri/target/release/bundle/ for installers.
pause
