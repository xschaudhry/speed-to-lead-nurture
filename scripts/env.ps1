# Shared setup for the run scripts: loads .env into this process and sets n8n's options.
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$envFile = Join-Path $Root '.env'
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$') {
      [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2].Trim('"', "'"), 'Process')
    }
  }
}
if (-not $env:PB_URL)    { $env:PB_URL = 'http://127.0.0.1:8095' }
if (-not $env:N8N_PORT)  { $env:N8N_PORT = '5678' }
if (-not $env:MESSAGE_MODE) { $env:MESSAGE_MODE = 'demo' }

# n8n: keep its data inside the project, no telemetry, local http, workflows may read env vars
$env:N8N_USER_FOLDER = Join-Path $Root 'n8n_data'
$env:N8N_DIAGNOSTICS_ENABLED = 'false'
$env:N8N_VERSION_NOTIFICATIONS_ENABLED = 'false'
$env:N8N_PERSONALIZATION_ENABLED = 'false'
$env:N8N_SECURE_COOKIE = 'false'
$env:N8N_BLOCK_ENV_ACCESS_IN_NODE = 'false'
$env:GENERIC_TIMEZONE = 'America/Detroit'
$env:TZ = 'America/Detroit'
