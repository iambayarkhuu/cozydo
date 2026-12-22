param(
    [string]$Version = "0.2.0",
    [switch]$FrameworkDependent
)

$ErrorActionPreference = "Stop"
$installerDir = $PSScriptRoot
$repoRoot = Split-Path -Parent $installerDir
$stagingDir = Join-Path $installerDir "staging\win-x64"
$distDir = Join-Path $repoRoot "dist"

# 1. Locate Inno Setup Compiler (ISCC.exe)
$isccCandidates = @(
    (Get-Command "iscc" -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source -ErrorAction SilentlyContinue),
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "${env:ProgramFiles}\Inno Setup 6\ISCC.exe",
    "${env:LocalAppData}\Programs\Inno Setup 6\ISCC.exe"
)
$iscc = $isccCandidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $iscc) {
    throw "Inno Setup 6 (ISCC.exe) not found. Install via: winget install JRSoftware.InnoSetup"
}

# 2. Build Vite frontend bundle
Write-Host "==> [1/4] Building CozyDo 3D Meadow Frontend..." -ForegroundColor Cyan
Push-Location (Join-Path $repoRoot "src\cozydo-web")
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Frontend build failed with exit code $LASTEXITCODE" }
}
finally {
    Pop-Location
}

# 3. Stop running CozyDo if active & clean staging directory
$running = Get-Process -Name "CozyDo" -ErrorAction SilentlyContinue
if ($running) {
    Write-Host "    Stopping running CozyDo instance(s)..." -ForegroundColor Yellow
    $running | Stop-Process -Force
    Start-Sleep -Milliseconds 400
}

if (Test-Path $stagingDir) {
    Remove-Item -Path $stagingDir -Recurse -Force
}
New-Item -ItemType Directory -Path $stagingDir -Force | Out-Null
if (-not (Test-Path $distDir)) {
    New-Item -ItemType Directory -Path $distDir -Force | Out-Null
}

# 4. Publish .NET 11 Host
$selfContainedFlag = if ($FrameworkDependent) { "false" } else { "true" }
Write-Host "==> [2/4] Publishing .NET 11 Host (win-x64, SelfContained=$selfContainedFlag)..." -ForegroundColor Cyan

$dotnet = "C:\Program Files\dotnet\dotnet.exe"
if (-not (Test-Path $dotnet)) { $dotnet = "dotnet" }

& $dotnet publish (Join-Path $repoRoot "src\CozyDo.Host\CozyDo.Host.csproj") `
    -c Release `
    -r win-x64 `
    --self-contained $selfContainedFlag `
    -p:Version=$Version `
    -p:DebugType=None `
    -p:DebugSymbols=false `
    -o $stagingDir
if ($LASTEXITCODE -ne 0) { throw "dotnet publish failed with exit code $LASTEXITCODE" }

# 5. Compile Inno Setup Windows Installer
Write-Host "==> [3/4] Compiling Windows Installer via Inno Setup 6..." -ForegroundColor Cyan
$issPath = Join-Path $installerDir "CozyDo.iss"
& $iscc "/DAppVersion=$Version" "/DSourceDir=$stagingDir" "/DOutputDir=$distDir" $issPath
if ($LASTEXITCODE -ne 0) { throw "ISCC failed with exit code $LASTEXITCODE" }

$setupExe = Join-Path $distDir "CozyDoSetup-$Version-win-x64.exe"
Write-Host ""
Write-Host "==> [4/4] Windows installer ready!" -ForegroundColor Green
Get-Item $setupExe | Select-Object FullName, @{N="SizeMB";E={[math]::Round($_.Length / 1MB, 2)}} | Format-Table -AutoSize
