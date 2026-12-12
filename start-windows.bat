@echo off
title Baustellen-Server
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js fehlt. Bitte von https://nodejs.org installieren. & pause & exit /b)
if not exist "node_modules\@anthropic-ai\sdk" (
  echo Installiere das KI-Paket ^(einmalig, braucht Internet^) ...
  call npm install --omit=dev --no-audit --no-fund
  if errorlevel 1 echo Hinweis: Installation fehlgeschlagen - der Server laeuft trotzdem, nur der KI-Assistent ist aus.
)
rem Drive-Spiegel: Ordner von "Google Drive fuer Desktop" automatisch finden (oder hier fest eintragen)
rem set "DRIVE_ORDNER=G:\Meine Ablage\Arbeit"
if not defined DRIVE_ORDNER for %%L in (G H I J K L M N O P Q R S T U V W X Y Z) do (
  if not defined DRIVE_ORDNER if exist "%%L:\Meine Ablage\" set "DRIVE_ORDNER=%%L:\Meine Ablage\Arbeit"
  if not defined DRIVE_ORDNER if exist "%%L:\My Drive\" set "DRIVE_ORDNER=%%L:\My Drive\Arbeit"
)
node server.js
pause
