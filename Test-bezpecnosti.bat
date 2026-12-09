@echo off
chcp 65001 >nul
title WhyUs PRO - bezpecnostni test
echo.
echo   WhyUs PRO - TESTOVACI zakladna pro bezpecnostni test (OWASP ZAP)
echo   -------------------------------------------------------------
echo   Pouziva ODDELENA data (slozka data-test), port 8766.
echo   Nic se neotevira, neaktualizuje ani neprepina obrazovky.
echo.
where node >nul 2>nul || (echo   Chybi Node.js. & pause & exit /b 1)
set CHVALY_TEST=1
set CHVALY_PORT=8766
set "CHVALY_DATA=%~dp0data-test"
if not exist "%CHVALY_DATA%" mkdir "%CHVALY_DATA%"
if exist "%~dp0data\db.json" if not exist "%CHVALY_DATA%\db.json" copy "%~dp0data\db.json" "%CHVALY_DATA%\db.json" >nul
echo   V OWASP ZAP zadejte adresu:  http://localhost:8766/studio
echo   Po testu toto okno zavrete. Slozku data-test pak muzete smazat.
echo.
node "%~dp0zakladna\server.js" --no-open
pause
