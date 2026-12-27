@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

echo =======================================
echo          OPEN STREAM
echo =======================================

where node >nul 2>&1
if errorlevel 1 (
  echo [GALAT] Pasang Node.js 20 atau lebih baru: https://nodejs.org/
  pause
  exit /b 1
)

rem pasang ulang bila ada pustaka yang belum ada (misalnya three untuk tema 3D setelah kit diperbarui)
set "NEED_INSTALL="
if not exist "node_modules\ws\package.json" set "NEED_INSTALL=1"
if not exist "node_modules\three\package.json" set "NEED_INSTALL=1"
if defined NEED_INSTALL (
  echo [1/2] Memasang pustaka...
  where pnpm >nul 2>&1
  if errorlevel 1 (
    call npm install --no-audit --no-fund
  ) else (
    call pnpm install --frozen-lockfile
  )
  if errorlevel 1 (
    echo [GALAT] Pemasangan pustaka gagal.
    pause
    exit /b 1
  )
) else (
  echo [1/2] Pustaka sudah siap.
)

powershell -NoProfile -Command "try { $h = Invoke-RestMethod -Uri 'http://127.0.0.1:3939/api/health' -TimeoutSec 2; if ($h.app -eq 'openstream') { exit 0 } } catch {}; exit 1" >nul 2>&1
if not errorlevel 1 (
  echo [2/2] Server sudah berjalan.
  goto :open
)

echo [2/2] Menjalankan server...
start "Open Stream" cmd /k "node src\server.js"
for /l %%i in (1,1,20) do (
  powershell -NoProfile -Command "try { Invoke-RestMethod -Uri 'http://127.0.0.1:3939/api/health' -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }" >nul 2>&1
  if not errorlevel 1 goto :open
  ping 127.0.0.1 -n 2 >nul
)
echo [GALAT] Server tidak siap dalam 20 detik. Lihat jendela "Open Stream".
pause
exit /b 1

:open
start "" "http://localhost:3939/home"
echo.
echo Beranda: http://localhost:3939/home
echo Panel: http://localhost:3939/panel
echo Overlay OBS: http://localhost:3939/overlay  (1080 x 1920)
exit /b 0
