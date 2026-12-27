@echo off
title Servidor SOUVANIC (Backend)
cd /d "%~dp0"
echo ===================================================
echo   Iniciando Backend de SOUVANIC en puerto 3000
echo ===================================================
node src/server.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo Ocurrio un error al ejecutar el servidor.
    pause
)
