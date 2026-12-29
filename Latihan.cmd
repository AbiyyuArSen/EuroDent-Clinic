@echo off
setlocal
cd /d "%~dp0"
title Euro Dent Clinic - ARTEMIA
where node.exe >nul 2>&1
if errorlevel 1 goto install
node.exe -e "require('node:sqlite')" >nul 2>&1
if errorlevel 1 goto install
node.exe --no-warnings start.mjs --latihan
if errorlevel 1 pause
exit /b
:install
echo Instal Node.js 24 LTS atau versi lebih baru, lalu jalankan kembali.
echo https://nodejs.org/
pause
exit /b 1

