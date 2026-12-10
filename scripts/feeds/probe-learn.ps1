# Probe whether Learn pages can be fetched from this machine.
# One GET per page. Stores status, dates and a hash only, never page text.
# No sign-in, no tokens. Usage: pwsh scripts/feeds/probe-learn.ps1
$pages = @(
  'https://learn.microsoft.com/en-us/intune/intune-service/fundamentals/what-is-intune',
  'https://learn.microsoft.com/en-us/entra/identity/conditional-access/overview',
  'https://learn.microsoft.com/en-us/defender-xdr/microsoft-365-defender',
  'https://learn.microsoft.com/en-us/powershell/microsoftgraph/overview',
  'https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/overview'
)
foreach ($url in $pages) {
  $row = [ordered]@{ url = $url; checked = (Get-Date).ToUniversalTime().ToString('yyyy-MM-dd HH:mm') + 'Z' }
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30 -UserAgent 'm365-reachability-probe'
    $bytes = $r.RawContentStream.ToArray()
    $sha = [System.BitConverter]::ToString([System.Security.Cryptography.SHA256]::Create().ComputeHash($bytes)).Replace('-', '').ToLower()
    $row.status = [int]$r.StatusCode
    $row.lastModified = [string]$r.Headers['Last-Modified']
    $row.etag = [string]$r.Headers['ETag']
    $row.bytes = $bytes.Length
    $row.sha256 = $sha
  } catch {
    $row.status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 'error' }
    $row.error = $_.Exception.Message
  }
  [pscustomobject]$row | ConvertTo-Json -Compress
}
