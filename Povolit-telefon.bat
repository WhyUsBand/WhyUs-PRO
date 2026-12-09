@echo off
chcp 65001 >nul
title WhyUs PRO - povolit telefon v siti
net session >nul 2>&1
if %errorlevel% neq 0 (
  echo Pozadam o spravcovska prava...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
echo.
echo Povoluji pripojeni telefonu na port 8765 - JEN v soukromych sitich (doma, v kostele).
echo Ve verejnych sitich (kavarna, hotel) zustane zakladna pro ostatni zavrena.
netsh advfirewall firewall delete rule name="WhyUs PRO 8765" >nul 2>&1
netsh advfirewall firewall add rule name="WhyUs PRO 8765" dir=in action=allow protocol=TCP localport=8765 profile=private,domain
echo.
echo Aktualni sit:
powershell -NoProfile -Command "Get-NetConnectionProfile | ForEach-Object { '   ' + $_.Name + '  ->  ' + $_.NetworkCategory }"
echo.
echo Pokud je u site v kostele napsano "Public", telefon se nepripoji.
choice /C AN /M "Nastavit aktualni sit jako Soukromou (Private)? Jen pokud jste v kostele nebo doma"
if %errorlevel%==1 powershell -NoProfile -Command "Get-NetConnectionProfile | Set-NetConnectionProfile -NetworkCategory Private" && echo Nastaveno.
echo.
echo Hotovo. Na telefonu znovu nactete stranku nebo naskenujte QR kod.
pause
