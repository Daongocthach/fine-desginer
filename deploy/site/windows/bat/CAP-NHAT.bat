@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\update-online.ps1" %*
pause
