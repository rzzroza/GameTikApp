@echo off
rem Buka overlay sebagai jendela vertikal terpisah untuk LIVE Studio "Tangkap jendela".
rem - Utamakan Chrome (LIVE Studio bisa mendaftar jendela Chrome), pakai Edge bila tidak ada.
rem - Profil browser terpisah: opsi di bawah tetap berlaku walau browser sedang terbuka.
rem - Cegah Windows menidurkan jendela saat tertutup (gambar tidak berhenti).
rem - Suara langsung berbunyi tanpa klik di halaman.
rem - Port debug 9333 (hanya mesin ini) untuk memeriksa suara dan gambar jendela bila perlu.
rem Jalankan run.bat dulu supaya server hidup. Ganti port: set OVERLAY_URL=http://localhost:<port>/overlay

if not defined OVERLAY_URL set "OVERLAY_URL=http://localhost:3939/overlay"
set "BROWSER=msedge"
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" set "BROWSER=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if exist "%LocalAppData%\Google\Chrome\Application\chrome.exe" set "BROWSER=%LocalAppData%\Google\Chrome\Application\chrome.exe"

start "" "%BROWSER%" --app=%OVERLAY_URL% --window-size=608,1080 --user-data-dir="%TEMP%\tiktok-live-kit-overlay" --disable-backgrounding-occluded-windows --disable-renderer-backgrounding --disable-background-timer-throttling --autoplay-policy=no-user-gesture-required --remote-debugging-port=9333
