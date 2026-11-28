@echo off
cd /d "%~dp0"
rem Liga celulares Android ao PC pelo cabo USB (via adb reverse).
if exist "%~dp0platform-tools\adb.exe" set "PATH=%~dp0platform-tools;%PATH%"
where adb >nul 2>nul
if errorlevel 1 (
  echo adb nao encontrado.
  echo Baixe o "SDK Platform-Tools for Windows" em:
  echo   https://developer.android.com/tools/releases/platform-tools
  echo e extraia a pasta "platform-tools" dentro desta pasta.
  pause
  exit /b 1
)
adb start-server >nul
set ACHOU=0
for /f "skip=1 tokens=1,2" %%a in ('adb devices') do (
  if "%%b"=="device" (
    adb -s %%a reverse tcp:8000 tcp:8000 >nul && echo Celular %%a conectado pelo cabo!
    set ACHOU=1
  )
  if "%%b"=="unauthorized" echo Celular %%a: aceite "Permitir depuracao USB" na tela do celular e rode de novo.
)
if "%ACHOU%"=="0" echo Nenhum celular encontrado. Ative a Depuracao USB e conecte o cabo.
echo.
echo No navegador do celular abra:  http://localhost:8000
echo (deixe o iniciar.bat rodando em outra janela)
pause
