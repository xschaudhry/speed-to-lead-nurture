# Starts the lead store (PocketBase) on port 8095. Admin UI: http://127.0.0.1:8095/_/
. (Join-Path $PSScriptRoot 'env.ps1')
& .\bin\pocketbase.exe serve `
  --dir=pb_data `
  --hooksDir=pb_hooks `
  --migrationsDir=pb_migrations `
  --publicDir=pb_public `
  --http=127.0.0.1:8095
