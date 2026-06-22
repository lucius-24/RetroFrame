@echo off
title RetroFrame Dev Server
cd /d "%~dp0"
echo Starting RetroFrame...
echo.
pnpm tauri dev
pause
