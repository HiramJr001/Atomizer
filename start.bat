@echo off
title ATOMIZER
echo.
echo   ATOMIZER // MARKET INTEL — um processo, tudo incluso.
echo.

if not exist "%~dp0node_modules" (
  echo   instalando dependencias ^(so na primeira vez^)...
  pushd "%~dp0"
  call npm install
  popd
)

start "ATOMIZER" cmd /k "cd /d %~dp0 && npm run dev"

timeout /t 7 /nobreak >nul
start http://localhost:3000

echo   Pronto. O catalogo se popula e atualiza sozinho.
timeout /t 4 >nul
