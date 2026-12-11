@echo off
cd /d "%~dp0"
if exist "C:\xampp\php\php.exe" (
  "C:\xampp\php\php.exe" xampp-api\sync_from_supabase.php
) else (
  php xampp-api\sync_from_supabase.php
)
echo.
pause
