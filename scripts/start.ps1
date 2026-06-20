# Start Docker containers
Write-Host "========== Starting Docker Containers ==========" -ForegroundColor Green

# Check if docker-compose.yml exists
if (-not (Test-Path "docker-compose.yml")) {
    Write-Error "docker-compose.yml not found in current directory"
    exit 1
}

# Check if .env exists
if (-not (Test-Path ".env")) {
    Write-Host "Creating .env from .env.example..." -ForegroundColor Yellow
    Copy-Item ".env.example" ".env"
}

# Start containers
Write-Host "Starting services..." -ForegroundColor Cyan
docker-compose up -d

# Wait for services to be healthy
Write-Host "Waiting for services to be healthy..." -ForegroundColor Cyan
$maxAttempts = 30
$attempt = 0
$allHealthy = $false

while ($attempt -lt $maxAttempts -and -not $allHealthy) {
    $attempt++
    Write-Host "  Attempt $attempt/$maxAttempts..." -ForegroundColor Gray
    
    # Check if all services are running
    $output = docker-compose ps --format json 2>$null
    
    if ($output) {
        try {
            $services = $output | ConvertFrom-Json -ErrorAction SilentlyContinue
            if ($null -eq $services) {
                Start-Sleep -Seconds 2
                continue
            }
            
            if ($services -is [array]) {
                $allHealthy = $services | Where-Object { $_.State -match "running|healthy" } | Measure-Object | Select-Object -ExpandProperty Count -eq $services.Count
            }
        }
        catch {
            # Ignore parsing errors
        }
    }
    
    if (-not $allHealthy) {
        Start-Sleep -Seconds 2
    }
}

Write-Host ""
Write-Host "Service Status:" -ForegroundColor Cyan
docker-compose ps

Write-Host ""
if ($allHealthy) {
    Write-Host "✓ All services are healthy!" -ForegroundColor Green
    Write-Host ""
    Write-Host "Services running:" -ForegroundColor Green
    Write-Host "  API: http://localhost:3000" -ForegroundColor Green
    Write-Host "  PostgreSQL: localhost:5432" -ForegroundColor Green
    Write-Host "  Redis: localhost:6379" -ForegroundColor Green
    Write-Host ""
    Write-Host "Test the API:" -ForegroundColor Green
    Write-Host "  curl -X POST http://localhost:3000/api/export -H 'Content-Type: application/json' -d '{\"type\":\"QUEUE\",\"priority\":5}'" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Run benchmarks:" -ForegroundColor Green
    Write-Host "  docker-compose exec api npm run benchmark" -ForegroundColor Cyan
}
else {
    Write-Host "✗ Services did not become healthy in time" -ForegroundColor Red
    Write-Host "Check logs with: docker-compose logs" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "========== Startup Complete ==========" -ForegroundColor Green
