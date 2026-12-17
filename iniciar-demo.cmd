@echo off
rem Arranca la demo en Windows con doble clic: instala dependencias la primera vez,
rem crea .env con datos de ejemplo y abre http://localhost:3000/demo.
setlocal
cd /d "%~dp0"
title Demo MCP API-Football

where node >nul 2>nul
if errorlevel 1 goto :sin_node

if exist "node_modules\" goto :deps_ok
echo.
echo  Primera vez: descargando las librerias del proyecto en esta carpeta (npm install).
echo  Tarda uno o dos minutos.
echo.
call npm install
if errorlevel 1 goto :fallo_install
:deps_ok

if exist ".env" goto :env_ok
echo  Creando .env con datos de ejemplo y un token nuevo...
node -e "const fs=require('fs');const t=require('crypto').randomBytes(32).toString('hex');fs.writeFileSync('.env',fs.readFileSync('.env.example','utf8').replace('cambia-esto-por-un-token-largo',t))"
if errorlevel 1 goto :fallo_env
:env_ok

set "TOKEN="
set "PORT=3000"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"MCP_AUTH_TOKEN=" .env') do set "TOKEN=%%b"
for /f "tokens=1,* delims==" %%a in ('findstr /b /c:"PORT=" .env') do set "PORT=%%b"
<nul set /p "=%TOKEN%"| clip

echo.
echo  ============================================================
echo   Token de la demo copiado: pegalo en la pagina con Ctrl+V.
echo   Termina en ...%TOKEN:~-6%. Si se pierde, esta en .env (MCP_AUTH_TOKEN).
echo  ============================================================
echo   En unos segundos se abre http://localhost:%PORT%/demo
echo   Deja esta ventana abierta mientras usas la pagina.
echo   Para apagar el servidor, cierra esta ventana.
echo.
start "" /min cmd /c "ping -n 7 127.0.0.1 >nul & start http://localhost:%PORT%/demo"
call npm run dev
echo.
echo  El servidor se detuvo. Si arriba sale un error, copialo y mandalo.
pause
exit /b 0

:sin_node
echo.
echo  No encuentro Node.js. Instala la version LTS desde https://nodejs.org,
echo  cierra esta ventana y vuelve a abrir este archivo.
pause
exit /b 1

:fallo_install
echo.
echo  npm install fallo. Copia el error de arriba y mandalo.
pause
exit /b 1

:fallo_env
echo.
echo  No pude crear .env. Copia .env.example como .env y cambia MCP_AUTH_TOKEN.
pause
exit /b 1
