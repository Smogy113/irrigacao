@echo off
cd /d "%~dp0"
echo Instalando dependencias (so demora na primeira vez)...
python -m pip install -r requirements.txt
echo.
python servidor.py
pause
