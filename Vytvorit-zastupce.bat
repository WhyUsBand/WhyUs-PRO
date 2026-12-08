@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut([Environment]::GetFolderPath('Desktop')+'\WhyUs PRO.lnk');$s.TargetPath='%~dp0Spustit.bat';$s.WorkingDirectory='%~dp0';$s.IconLocation='%~dp0zakladna\web\icon.ico';$s.Save()"
echo Zastupce "WhyUs PRO" je na plose.
pause
