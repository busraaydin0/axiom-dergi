@echo off
chcp 65001 >nul
cd /d "%~dp0"
if "%~1"=="" (node eski-kayitlari-tasi.mjs) else (node eski-kayitlari-tasi.mjs "%~1")
echo.
pause
