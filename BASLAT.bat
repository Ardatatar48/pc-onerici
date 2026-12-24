@echo off
chcp 65001 >nul
title PC Onerici
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel%==0 goto calistir

if exist "%ProgramFiles%\nodejs\node.exe" goto yol_ekle

echo.
echo  Node.js bulunamadi. Simdi otomatik kuruluyor, bir kere yapilir, 1-2 dakika surer...
echo.
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements

:yol_ekle
set "PATH=%ProgramFiles%\nodejs;%PATH%"
where node >nul 2>nul
if %errorlevel%==0 goto calistir

echo.
echo  Node.js otomatik kurulamadi.
echo  Acilan sayfadan LTS surumunu indirip kur, sonra bu dosyaya tekrar cift tikla.
start "" https://nodejs.org
pause
exit /b

:calistir
rem OneDrive icindeki klasorlerde Node.js "EPERM lstat" hatasi verebiliyor.
rem Bu yuzden uygulama yerel bir klasore kopyalanip oradan calistirilir.
set "HEDEF=%LOCALAPPDATA%\PC-Onerici"
robocopy "%~dp0." "%HEDEF%" /MIR /XD node_modules .git /NFL /NDL /NJH /NJS /NP >nul
if not exist "%HEDEF%\server.js" set "HEDEF=%~dp0."
cd /d "%HEDEF%"

echo.
echo  PC Onerici baslatiliyor, tarayicin birazdan acilacak...
echo  Bu siyah pencereyi KAPATMA. Kapatirsan uygulama durur.
echo.
node --preserve-symlinks --preserve-symlinks-main server.js
echo.
echo  Uygulama durdu.
pause
