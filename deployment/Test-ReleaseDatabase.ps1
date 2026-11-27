$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$testId = [Guid]::NewGuid().ToString('N')
$source = "LifeFlowReleaseSource_$testId"
$restored = "LifeFlowReleaseRestore_$testId"
$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$artifactName = "LifeFlowReleaseDatabase_$testId"
$artifacts = [IO.Path]::GetFullPath((Join-Path $tempRoot $artifactName))
$instance = '(localdb)\MSSQLLocalDB'
$originalConnection = $env:ConnectionStrings__LifeFlow
$taskId = [Guid]::NewGuid()
$ownerId = [Guid]::NewGuid()

function Invoke-TestSql([string]$database, [string]$query) {
    sqlcmd -S $instance -d $database -E -C -I -b -Q $query
    if ($LASTEXITCODE -ne 0) { throw "SQL check failed in $database with exit code $LASTEXITCODE." }
}

function Invoke-TestMigration([string]$target) {
    $migrationArgs = @('database', 'update')
    if ($target) { $migrationArgs += $target }
    dotnet ef @migrationArgs --project backend/src/LifeFlow.Infrastructure --startup-project backend/src/LifeFlow.API --configuration Release --no-build
    if ($LASTEXITCODE -ne 0) { throw "Test migration failed with exit code $LASTEXITCODE." }
}

function Protect-SqlValue([string]$value) {
    return "N'" + $value.Replace("'", "''") + "'"
}

Push-Location -LiteralPath $repo
try {
    New-Item -ItemType Directory -Path $artifacts | Out-Null
    $backup = Protect-SqlValue (Join-Path $artifacts 'lifeflow.bak')
    $data = Protect-SqlValue (Join-Path $artifacts 'restored.mdf')
    $log = Protect-SqlValue (Join-Path $artifacts 'restored.ldf')

    dotnet build backend/src/LifeFlow.API -c Release --disable-build-servers
    if ($LASTEXITCODE -ne 0) { throw "Release API build failed with exit code $LASTEXITCODE." }
    $env:ConnectionStrings__LifeFlow = "Server=$instance;Database=$source;Integrated Security=true;TrustServerCertificate=true"
    Invoke-TestMigration '20261126173723_DailyLifeAndProductivity'
    Invoke-TestSql $source @"
SET NOCOUNT ON;
INSERT dbo.AspNetUsers (Id, DisplayName, EmailConfirmed, PhoneNumberConfirmed, TwoFactorEnabled, LockoutEnabled, AccessFailedCount)
VALUES ('$ownerId', N'Release test owner', 0, 0, 0, 0, 0);
INSERT dbo.Tasks (Id, UserId, Title, Status, Priority, SortOrder, Version, CreatedAt, UpdatedAt)
VALUES ('$taskId', '$ownerId', N'Preserve this task', 0, 0, 0, 7, SYSUTCDATETIME(), SYSUTCDATETIME());
"@
    Invoke-TestMigration
    $check = @"
SET NOCOUNT ON;
IF NOT EXISTS (SELECT 1 FROM dbo.Tasks WHERE Id = '$taskId' AND UserId = '$ownerId'
    AND Title = N'Preserve this task' AND Version = 7 AND DATALENGTH(SyncStamp) = 8)
    THROW 51000, 'The seeded task or its version did not survive.', 1;
IF OBJECT_ID('dbo.SyncReceipts') IS NULL OR OBJECT_ID('dbo.AccountFileErasure') IS NULL
    THROW 51001, 'Phase 3 database tables are missing.', 1;
"@
    Invoke-TestSql $source $check
    Invoke-TestSql master @"
BACKUP DATABASE [$source] TO DISK = $backup WITH COPY_ONLY, CHECKSUM;
RESTORE VERIFYONLY FROM DISK = $backup WITH CHECKSUM;
RESTORE DATABASE [$restored] FROM DISK = $backup WITH CHECKSUM,
    MOVE N'$source' TO $data,
    MOVE N'$($source)_log' TO $log;
"@
    Invoke-TestSql $restored $check
    Write-Host 'Phase 2 upgrade and SQL backup restore passed with the seeded task intact.'
} finally {
    try {
        Invoke-TestSql master "DROP DATABASE IF EXISTS [$restored]; DROP DATABASE IF EXISTS [$source];"
        if ($artifacts.StartsWith($tempRoot, [StringComparison]::OrdinalIgnoreCase) -and
            (Split-Path -Leaf $artifacts) -eq $artifactName -and (Test-Path -LiteralPath $artifacts)) {
            Remove-Item -LiteralPath $artifacts -Recurse -Force
        }
    } finally {
        $env:ConnectionStrings__LifeFlow = $originalConnection
        Pop-Location
    }
}
