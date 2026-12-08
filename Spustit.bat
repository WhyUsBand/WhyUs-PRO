@echo off
chcp 65001 >nul
title WhyUs PRO - zakladna
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo.
  echo  Na tomto pocitaci neni nainstalovany Node.js.
  echo  Otevru stranku ke stazeni - nainstalujte verzi LTS a pak spustte Spustit.bat znovu.
  echo.
  start "" https://nodejs.org/
  pause
  exit /b
)
:start
node zakladna\server.js
if %errorlevel%==3 (
  echo.
  echo  Aktualizace stazena, spoustim novou verzi...
  goto start
)
echo.
echo  Zakladna se ukoncila.
pause
