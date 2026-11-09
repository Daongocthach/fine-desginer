@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\upgrade.ps1" -ReplaceData %*
pause
