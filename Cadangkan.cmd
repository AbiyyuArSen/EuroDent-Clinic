@echo off
setlocal
cd /d "%~dp0"
title Cadangan Euro Dent Clinic
node.exe --no-warnings backup.mjs
pause

