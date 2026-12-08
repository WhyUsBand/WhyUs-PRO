@echo off
title WhyUs PRO - povolit telefon v siti
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Pozadam o spravcovska prava...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
echo Povoluji pripojeni telefonu na port 8765 (vsechny typy siti)...
netsh advfirewall firewall delete rule name="WhyUs PRO 8765" >nul 2>&1
netsh advfirewall firewall add rule name="WhyUs PRO 8765" dir=in action=allow protocol=TCP localport=8765 profile=any
echo.
echo Hotovo. Na telefonu znovu nactete stranku nebo naskenujte QR kod.
pause
