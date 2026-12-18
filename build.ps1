param(
    [switch]$Run,
    [switch]$Installer
)

$ErrorActionPreference = "Stop"
$repoRoot = $PSScriptRoot

if ($Installer) {
    & (Join-Path $repoRoot "installer\build-installer.ps1")
    exit $LASTEXITCODE
}

Write-Host "==> [1/2] Building CozyDo 3D Meadow Frontend (Vite + React Three Fiber)..." -ForegroundColor Cyan
Push-Location (Join-Path $repoRoot "src\cozydo-web")
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

Write-Host "==> [2/2] Building CozyDo .NET 11 Multi-Monitor Desktop Host..." -ForegroundColor Cyan
$running = Get-Process -Name "CozyDo" -ErrorAction SilentlyContinue
if ($running) {
    Write-Host "    Stopping running CozyDo instance(s) before rebuild..." -ForegroundColor Yellow
    $running | Stop-Process -Force
    Start-Sleep -Milliseconds 400
}

$dotnet = "C:\Program Files\dotnet\dotnet.exe"
if (-not (Test-Path $dotnet)) { $dotnet = "dotnet" }

& $dotnet build (Join-Path $repoRoot "src\CozyDo.Host\CozyDo.Host.csproj") -c Release
if ($LASTEXITCODE -ne 0) { throw ".NET 11 host build failed with exit code $LASTEXITCODE" }

$exePath = Join-Path $repoRoot "src\CozyDo.Host\bin\Release\net11.0-windows\CozyDo.exe"
Write-Host ""
Write-Host "Build succeeded! Standalone executable:" -ForegroundColor Green
Write-Host "  $exePath" -ForegroundColor Yellow

if ($Run) {
    Write-Host "Launching CozyDo on your desktop..." -ForegroundColor Cyan
    Start-Process -FilePath $exePath
}
