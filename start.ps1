# POS one-click launcher: starts Docker Desktop if needed, frees app ports, runs the stack.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$Ports = @(5000, 5173, 3307)
# Processes that belong to Docker itself must never be killed.
$DockerProcNames = @('com.docker.backend', 'com.docker.build', 'Docker Desktop', 'docker', 'dockerd', 'wslrelay', 'vpnkit', 'vpnkit-bridge', 'com.docker.proxy')

function Test-DockerReady {
    docker info *> $null
    return ($LASTEXITCODE -eq 0)
}

# 1. Docker Desktop
if (-not (Test-DockerReady)) {
    $desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
    if (-not (Test-Path $desktop)) { throw "Docker Desktop not found at $desktop" }
    Write-Host 'Starting Docker Desktop...'
    Start-Process $desktop
    $deadline = (Get-Date).AddMinutes(3)
    while (-not (Test-DockerReady)) {
        if ((Get-Date) -gt $deadline) { throw 'Docker did not become ready within 3 minutes.' }
        Start-Sleep -Seconds 3
    }
}
Write-Host 'Docker is ready.'

# 2. Free ports held by non-Docker processes
foreach ($port in $Ports) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($ownerPid in ($conns | Select-Object -ExpandProperty OwningProcess -Unique)) {
        $proc = Get-Process -Id $ownerPid -ErrorAction SilentlyContinue
        if (-not $proc) { continue }
        if ($DockerProcNames -contains $proc.ProcessName) {
            Write-Host "Port $port is used by Docker ($($proc.ProcessName)); leaving it alone."
            continue
        }
        Write-Host "Port $port is held by $($proc.ProcessName) (PID $ownerPid). Stopping it."
        Stop-Process -Id $ownerPid -Force
    }
}

# 3. Bring up the stack
docker compose up -d --build
if ($LASTEXITCODE -ne 0) { throw 'docker compose up failed.' }

# 4. Wait for backend health, then open the app
$healthy = $false
for ($i = 0; $i -lt 60; $i++) {
    try {
        $r = Invoke-WebRequest -Uri 'http://localhost:5000/api/health' -UseBasicParsing -TimeoutSec 2
        if ($r.StatusCode -eq 200) { $healthy = $true; break }
    } catch { }
    Start-Sleep -Seconds 2
}
if (-not $healthy) { Write-Warning 'Backend health check did not pass; check: docker compose logs backend' }

Start-Process 'http://localhost:5173'
Write-Host 'POS running: frontend http://localhost:5173 | backend http://localhost:5000 | mysql localhost:3307'
