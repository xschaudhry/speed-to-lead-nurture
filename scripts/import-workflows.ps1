# Imports every workflow in n8n/workflows into your local n8n and publishes (activates) it.
# Run once after npm install, and again after pulling workflow changes. n8n can be stopped or running.
. (Join-Path $PSScriptRoot 'env.ps1')
foreach ($file in Get-ChildItem (Join-Path $Root 'n8n\workflows') -Filter *.json) {
  $wf = Get-Content $file.FullName -Raw | ConvertFrom-Json
  & .\node_modules\.bin\n8n.cmd import:workflow --input=$($file.FullName)
  & .\node_modules\.bin\n8n.cmd publish:workflow --id=$($wf.id)
  Write-Host "Imported and published: $($wf.name)"
}
