@echo off
chcp 65001 >nul
rem Cap nhat code FineDesign (giu nguyen du lieu). Can da cai FineDesign bang file .exe.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Dang xin quyen Administrator...
  powershell -NoProfile -Command "Start-Process -FilePath \"%~f0\" -Verb RunAs"
  exit /b
)
echo.
echo === CAP NHAT FINEDESIGN ===
echo Du lieu (database, uploads, cau hinh) duoc giu nguyen va sao luu truoc khi cap nhat.
echo FineDesign se tam dung khoang 1 phut.
echo.
pause
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\apply-update.ps1" -PackageDir "%~dp0."
echo.
pause
