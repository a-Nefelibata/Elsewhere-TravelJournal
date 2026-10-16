param([string]$Container = 'tasksagent-postgres-1', [string]$AdminUser = 'tasksagent')
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path $PSScriptRoot -Parent
$envFile = Join-Path $projectRoot 'backend/.env'

function Invoke-DatabaseSql([string]$Sql) {
    $result = $Sql | docker exec -i $Container psql -X -q -t -A -U $AdminUser -d postgres -v ON_ERROR_STOP=1 2>&1
    if ($LASTEXITCODE -ne 0) { throw 'Database provisioning failed. Check the container and administrator access.' }
    return (($result | ForEach-Object { "$_" }) -join "`n").Trim()
}

$roleExists = Invoke-DatabaseSql "SELECT count(*) FROM pg_roles WHERE rolname = 'travel_journal';"
if ($roleExists -eq '0') {
    if (Test-Path -LiteralPath $envFile) { throw 'Local .env already exists. Refusing to overwrite credentials.' }
    $randomBytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($randomBytes)
    $databasePassword = [Convert]::ToHexString($randomBytes).ToLowerInvariant()
    # Password is generated hex, never taken from user input or printed.
    $null = Invoke-DatabaseSql "CREATE ROLE travel_journal LOGIN PASSWORD '$databasePassword' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOINHERIT;"
    $envText = @"
DATABASE_URL=postgresql+psycopg://travel_journal:${databasePassword}@127.0.0.1:5432/travel_journal
UPLOAD_DIR=uploads
APP_TIMEZONE=Asia/Shanghai
ALLOWED_ORIGINS=["http://localhost:5173","http://127.0.0.1:5173"]
"@
    [System.IO.File]::WriteAllText($envFile, $envText, [System.Text.UTF8Encoding]::new($false))
} elseif (-not (Test-Path -LiteralPath $envFile)) {
    throw 'Role already exists but backend/.env is missing. Refusing to reset its password.'
}

foreach ($databaseName in @('travel_journal', 'travel_journal_test')) {
    $databaseExists = Invoke-DatabaseSql "SELECT count(*) FROM pg_database WHERE datname = '$databaseName';"
    if ($databaseExists -eq '0') {
        $null = Invoke-DatabaseSql "CREATE DATABASE $databaseName OWNER travel_journal;"
        $null = Invoke-DatabaseSql "REVOKE ALL ON DATABASE $databaseName FROM PUBLIC;"
        Write-Output "Created independent database: $databaseName"
    } else {
        $owner = Invoke-DatabaseSql "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = '$databaseName';"
        if ($owner -ne 'travel_journal') { throw "Unexpected database owner for $databaseName. No changes made to that database." }
        Write-Output "Reusing independent database: $databaseName"
    }
}
Write-Output 'Credentials kept in backend/.env; existing TasksAgent databases and volumes preserved.'
