# Starts both services in their own windows: the lead store (PocketBase) and n8n.
$here = $PSScriptRoot
Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $here 'run-pb.ps1')
Start-Process powershell -ArgumentList '-NoExit', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $here 'run-n8n.ps1')
Write-Host 'Lead store: http://127.0.0.1:8095   n8n: http://localhost:5678'
