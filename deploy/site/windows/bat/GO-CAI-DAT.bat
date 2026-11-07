@echo off
rem Go cai dat FINE Designer (khong pause: thu muc cai dat se bi xoa sau khi dong).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\uninstall.ps1" %*
exit /b
