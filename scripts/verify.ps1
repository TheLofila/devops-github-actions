param(
    [Parameter(Mandatory = $true)]
    [int]$Port
)

$ErrorActionPreference = 'Stop'
$baseUrl = "http://127.0.0.1:$Port"

$health = Invoke-RestMethod -Uri "$baseUrl/health" -TimeoutSec 10
if ($health.status -cne 'ok' -or $health.database -cne 'connected') {
    throw 'The application or its database connection is unavailable.'
}
Write-Output 'PASS: Web application is healthy and connected to PostgreSQL.'

$sql = "SELECT json_build_object('items', COALESCE(json_agg(items ORDER BY id), '[]'::json)) FROM items"
$dbJson = (docker compose exec -T db psql -h 127.0.0.1 -Atq -v ON_ERROR_STOP=1 -c $sql) -join "`n"
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace($dbJson)) {
    throw 'Could not read the sample rows directly from PostgreSQL.'
}
$dbRows = (ConvertFrom-Json -InputObject $dbJson).items

$response = Invoke-WebRequest -UseBasicParsing -Uri "$baseUrl/" -TimeoutSec 10
$html = [xml]$response.Content
$webRows = @($html.SelectNodes('/html/body/main/table/tbody/tr'))

Write-Output "Rows in PostgreSQL: $($dbRows.Count)"
Write-Output "Rows in the web page: $($webRows.Count)"
if ($dbRows.Count -eq 0 -or $dbRows.Count -ne $webRows.Count) {
    throw 'The row count in PostgreSQL and in the web page does not match.'
}

for ($index = 0; $index -lt $dbRows.Count; $index++) {
    $dbRow = $dbRows[$index]
    $cells = $webRows[$index].SelectNodes('td')
    if ($cells.Count -ne 2 -or $cells[0].InnerText -cne [string]$dbRow.id -or
        $cells[1].InnerText -cne $dbRow.name) {
        throw "The web page row for database ID $($dbRow.id) does not match PostgreSQL."
    }
    Write-Output "PASS: $($dbRow.id) | $($dbRow.name)"
}

Write-Output 'PASS: Every ID and name displayed in the web page matches PostgreSQL.'
