# Starts n8n on port 5678 with its data in n8n_data/. Editor: http://localhost:5678
. (Join-Path $PSScriptRoot 'env.ps1')
& .\node_modules\.bin\n8n.cmd start
