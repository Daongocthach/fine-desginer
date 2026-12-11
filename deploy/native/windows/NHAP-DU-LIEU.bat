@echo off
chcp 65001 >nul
rem Nhap toan bo du lieu FineDesign (database, uploads, storage, 9Router) vao may nay.
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Dang xin quyen Administrator...
  powershell -NoProfile -Command "Start-Process -FilePath \"%~f0\" -Verb RunAs"
  exit /b
)
echo.
echo === NHAP DU LIEU FINEDESIGN ===
echo Du lieu hien tai tren may nay se duoc sao luu roi thay bang du lieu trong goi nay.
echo.
pause
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\import-data.ps1" -PackageDir "%~dp0."
echo.
pause
