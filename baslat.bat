@echo off
chcp 65001 >nul
title Dergi Sistemi
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurun, sonra bu dosyayi tekrar calistirin.
  start https://nodejs.org
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -v') do set NV=%%v
set NV=%NV:v=%
if %NV% LSS 22 (
  echo [HATA] Node.js 22 veya uzeri gerekli. Su an: & node -v
  echo https://nodejs.org adresinden guncel LTS surumunu kurun.
  start https://nodejs.org
  pause
  exit /b 1
)

if not exist "server\node_modules" (
  echo Sunucu paketleri kuruluyor...
  pushd server & call npm install & popd
)
if not exist "client\node_modules" (
  echo Arayuz paketleri kuruluyor...
  pushd client & call npm install & popd
)

echo Baslatiliyor...
start "Dergi API (kapatmayin)" cmd /k "cd /d %~dp0server && npm start"
start "Dergi Arayuz (kapatmayin)" cmd /k "cd /d %~dp0client && npm run dev"
timeout /t 8 /nobreak >nul
start http://localhost:5173
echo.
echo Tarayici acildi. Giris: yazar@ornek.org / editor@ornek.org / admin@ornek.org  sifre: demo1234
echo Kapatmak icin acilan iki siyah pencereyi kapatin.
pause
