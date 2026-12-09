# Richtet den Sync-Server von Stahlkörper bei Cloudflare ein (kostenlos, ohne Kreditkarte).
# Start: Doppelklick auf "Sync-Server einrichten.bat" im selben Ordner.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Step($text) { Write-Host "`n== $text" -ForegroundColor Cyan }

Step '1/4  Node.js prüfen'
if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
  Write-Host 'Node.js fehlt. Installiere es von https://nodejs.org (LTS) und starte dieses Skript noch einmal.' -ForegroundColor Red
  Read-Host 'Enter zum Schließen'; exit 1
}

Step '2/4  Bei Cloudflare anmelden (es öffnet sich der Browser, dort einloggen oder kostenlos registrieren)'
npx --yes wrangler login
if ($LASTEXITCODE -ne 0) { Write-Host 'Anmeldung abgebrochen.' -ForegroundColor Red; Read-Host 'Enter zum Schließen'; exit 1 }

Step '3/4  Speicher anlegen'
$toml = Get-Content -Raw 'wrangler.toml'
if ($toml -match 'REPLACE_WITH_KV_ID') {
  $out = (npx --yes wrangler kv namespace create DATA 2>&1 | Out-String)
  Write-Host $out
  if ($out -notmatch '"?id"?\s*[:=]\s*"([0-9a-f]{32})"') {
    Write-Host 'Die Speicher-ID wurde nicht gefunden. Kopiere sie aus der Ausgabe oben in server\wrangler.toml (statt REPLACE_WITH_KV_ID).' -ForegroundColor Yellow
    Read-Host 'Enter zum Schließen'; exit 1
  }
  $toml = $toml -replace 'REPLACE_WITH_KV_ID', $Matches[1]
  Set-Content -Path 'wrangler.toml' -Value $toml -Encoding utf8
}

Step '4/4  Server hochladen'
$deploy = (npx --yes wrangler deploy 2>&1 | Out-String)
Write-Host $deploy
if ($deploy -notmatch '(https://[a-z0-9.-]+\.workers\.dev)') {
  if ($deploy -match 'subdomain') {
    Write-Host 'Cloudflare braucht einmalig einen Namen fuer deine Adresse. Waehle ihn im Dashboard unter Workers und Pages (ohne deinen echten Namen), dann starte dieses Skript noch einmal.' -ForegroundColor Yellow
    Read-Host 'Enter zum Schliessen'; exit 1
  }
  Write-Host 'Die Adresse wurde nicht gefunden. Schau in die Ausgabe oben nach einer Adresse mit .workers.dev.' -ForegroundColor Yellow
  Read-Host 'Enter zum Schließen'; exit 1
}
$url = $Matches[1]
Set-Clipboard -Value $url

$config = Join-Path $PSScriptRoot '..\src\services\sync-config.ts'
if (Test-Path $config) {
  (Get-Content -Raw $config) -replace "DEFAULT_SYNC_URL = '[^']*'", "DEFAULT_SYNC_URL = '$url'" | Set-Content -Path $config -Encoding utf8
}

Write-Host "`nFertig. Deine Server-Adresse (liegt in der Zwischenablage):" -ForegroundColor Green
Write-Host "  $url" -ForegroundColor Green
Write-Host "`nNächster Schritt: sag Claude 'Server ist da' (die Adresse ist schon in der App-Konfiguration eingetragen), dann wird die App neu ausgeliefert."
Write-Host "Alternativ in der App: Einstellungen > Konto > Server-Adresse einfügen."
Read-Host "`nEnter zum Schließen"
