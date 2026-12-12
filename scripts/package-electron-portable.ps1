# Build a standalone local Windows portable Electron build (no installer,
# no packaging downloads, no commits/pushes). Output: local-app\Rascals\Rascals.exe
# Requires: npm install (electron binary), npm run build:single.
# Run:  powershell -NoProfile -ExecutionPolicy Bypass -File scripts\package-electron-portable.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$out = Join-Path $root 'local-app\Rascals'
$app = Join-Path $out 'resources\app'
$electronDist = Join-Path $root 'node_modules\electron\dist'

if (-not (Test-Path (Join-Path $electronDist 'electron.exe'))) {
  throw 'Electron binary not found. Run npm install first.'
}

# Frontend: one self-contained HTML file.
npm run build:single

if (Test-Path $out) { Remove-Item -Recurse -Force $out }
New-Item -ItemType Directory -Force -Path $app | Out-Null
Copy-Item -Path (Join-Path $electronDist '*') -Destination $out -Recurse -Force
if (Test-Path (Join-Path $out 'electron.exe')) { Rename-Item -LiteralPath (Join-Path $out 'electron.exe') -NewName 'Rascals.exe' }

New-Item -ItemType Directory -Force -Path (Join-Path $app 'electron') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $app 'single-file') | Out-Null
Copy-Item (Join-Path $root 'electron\*.cjs') (Join-Path $app 'electron') -Force
Copy-Item (Join-Path $root 'single-file\rascals-web.html') (Join-Path $app 'single-file\rascals-web.html') -Force

@{ name='rascals-local'; version='0.2.4'; description='Rascals - private peer-to-peer chat (local testing build)'; main='electron/main.cjs'; type='commonjs'; license='MIT' } |
  ConvertTo-Json -Depth 3 | Set-Content -Path (Join-Path $app 'package.json') -Encoding UTF8

@'
@echo off
set RASCALS_DISABLE_UPDATER=1
start "" "%~dp0Rascals.exe"
'@ | Set-Content -Path (Join-Path $out 'Run-Rascals.bat') -Encoding ASCII

Write-Host "Portable app ready: $(Join-Path $out 'Rascals.exe')"
Write-Host "Or run $(Join-Path $out 'Run-Rascals.bat')"
