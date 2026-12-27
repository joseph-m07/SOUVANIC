@echo off
title Servidor SOUVANIC v1.0
cd /d "%~dp0Backend"
echo ===================================================
echo   Iniciando SOUVANIC en puerto 3000
echo   Abrir en navegador: http://localhost:3000
echo   Para detener el servidor: Ctrl + C
echo ===================================================
node src/server.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Ocurrio un error al ejecutar el servidor.
    pause
)
