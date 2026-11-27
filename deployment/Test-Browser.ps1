param(
    [switch]$IncludeExpo,
    [switch]$UseEdge,
    [switch]$ProductionWeb
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$api = Join-Path $repo 'backend/src/LifeFlow.API'
$infra = Join-Path $repo 'backend/src/LifeFlow.Infrastructure'
$web = Join-Path $repo 'frontend/apps/web'
$testId = [Guid]::NewGuid().ToString('N')
$database = "LifeFlowBrowserTests_$testId"
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$artifacts = [IO.Path]::GetFullPath((Join-Path $tempRoot "LifeFlowBrowserTests_$testId"))
$variables = @('ASPNETCORE_ENVIRONMENT', 'ASPNETCORE_URLS', 'ConnectionStrings__LifeFlow',
    'Email__DevelopmentMailbox', 'LIFEFLOW_E2E_MAIL', 'LIFEFLOW_E2E_EXPO', 'LIFEFLOW_E2E_EDGE', 'LIFEFLOW_E2E_RELEASE', 'CI')
$original = @{}
foreach ($key in $variables) { $original[$key] = [Environment]::GetEnvironmentVariable($key) }
$process = $null
$databaseRequested = $false
$passed = $false

function Check-Exit([string]$operation) {
    if ($LASTEXITCODE -ne 0) { throw "$operation failed with exit code $LASTEXITCODE." }
}

Push-Location -LiteralPath $repo
try {
    $env:ASPNETCORE_ENVIRONMENT = 'Development'
    $env:ASPNETCORE_URLS = 'http://localhost:5080'
    $env:ConnectionStrings__LifeFlow = "Server=(localdb)\MSSQLLocalDB;Database=$database;Integrated Security=true;TrustServerCertificate=true"
    $env:Email__DevelopmentMailbox = Join-Path $artifacts 'mail'
    $env:LIFEFLOW_E2E_MAIL = $env:Email__DevelopmentMailbox
    $env:LIFEFLOW_E2E_EXPO = if ($IncludeExpo) { '1' } else { '0' }
    $env:LIFEFLOW_E2E_EDGE = if ($UseEdge) { '1' } else { '0' }
    $env:LIFEFLOW_E2E_RELEASE = if ($ProductionWeb) { '1' } else { '0' }
    $env:CI = '1'
    New-Item -ItemType Directory -Path $artifacts | Out-Null

    dotnet build backend/src/LifeFlow.API -v quiet --disable-build-servers -m:1
    Check-Exit 'API build'
    sqllocaldb start MSSQLLocalDB
    Check-Exit 'SQL Server LocalDB start'
    $databaseRequested = $true
    dotnet ef database update --project $infra --startup-project $api --no-build
    Check-Exit 'Database migration'

    $dll = Join-Path $api 'bin/Debug/net10.0/LifeFlow.API.dll'
    $startOptions = @{
        FilePath = (Get-Command dotnet).Source
        ArgumentList = '"' + $dll + '"'
        WorkingDirectory = $api
        WindowStyle = 'Hidden'
        PassThru = $true
        RedirectStandardOutput = Join-Path $artifacts 'api.log'
        RedirectStandardError = Join-Path $artifacts 'api-error.log'
    }
    $process = Start-Process @startOptions
    $deadline = (Get-Date).AddSeconds(45)
    $ready = $false
    do {
        if ($process.HasExited) { throw 'The test API exited. Check its logs.' }
        try { $ready = (Invoke-WebRequest 'http://localhost:5080/health/ready' -TimeoutSec 2).StatusCode -eq 200 }
        catch { Start-Sleep -Milliseconds 300 }
    } until ($ready -or (Get-Date) -ge $deadline)
    if (!$ready) { throw 'The test API did not become ready.' }
    $schema = Invoke-RestMethod 'http://localhost:5080/openapi/v1.json' -TimeoutSec 15
    $routes = $schema.paths.PSObject.Properties.Name
    if ($routes -notcontains '/api/v1/auth/login' -or $routes -notcontains '/api/v1/tasks') {
        throw 'OpenAPI did not list the authentication and task routes.'
    }
    Write-Host "Verified OpenAPI $($schema.openapi) with $($routes.Count) paths."

    Push-Location -LiteralPath $web
    try {
        npm.cmd run test:e2e
        Check-Exit 'Browser tests'
    } finally { Pop-Location }
    $passed = $true
} finally {
    if ($process -and !$process.HasExited) { Stop-Process -Id $process.Id -ErrorAction SilentlyContinue }
    if ($databaseRequested) {
        dotnet ef database drop --force --project $infra --startup-project $api --no-build
        if ($LASTEXITCODE -ne 0) { Write-Warning "Could not clean up dedicated test database $database." }
    }
    foreach ($key in $variables) { [Environment]::SetEnvironmentVariable($key, $original[$key]) }
    if ($passed -and $artifacts.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
        (Split-Path -Leaf $artifacts) -eq "LifeFlowBrowserTests_$testId") {
        Remove-Item -Recurse -Force -LiteralPath $artifacts
    } elseif (Test-Path -LiteralPath $artifacts) {
        Write-Host "Browser test logs are in $artifacts"
    }
    Pop-Location
}
