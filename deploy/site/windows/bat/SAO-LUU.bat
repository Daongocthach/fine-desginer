@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\backup.ps1" %*
pause
