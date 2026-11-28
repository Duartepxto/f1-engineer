$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$node = (Get-Command node.exe).Source
$portConfig = Get-Content -LiteralPath '.env' -ErrorAction SilentlyContinue |
    Select-String '^\s*HTTP_PORT\s*=\s*(\d+)\s*$' | Select-Object -Last 1
$port = if ($env:HTTP_PORT) { $env:HTTP_PORT } elseif ($portConfig) { $portConfig.Matches[0].Groups[1].Value } else { '4785' }
$address = "http://127.0.0.1:$port"

function Test-Engineer {
    try {
        $response = Invoke-RestMethod "$address/api/config" -TimeoutSec 1
        return $null -ne $response.whisper -and $null -ne $response.udpPort
    } catch { return $false }
}

if (-not (Test-Engineer)) {
    $server = Start-Process -FilePath $node -ArgumentList '--env-file-if-exists=.env', 'server/main.mjs' -WorkingDirectory $PWD.Path -WindowStyle Hidden -PassThru
    for ($attempt = 0; $attempt -lt 16; $attempt++) {
        if (Test-Engineer) { break }
        if ($server.HasExited) { throw 'O servico terminou. Corre npm start para ver o erro.' }
        Start-Sleep -Milliseconds 250
    }
    if (-not (Test-Engineer)) { throw 'O servico local nao respondeu.' }
}

$edge = Join-Path ${env:ProgramFiles(x86)} 'Microsoft/Edge/Application/msedge.exe'
if (Test-Path -LiteralPath $edge) {
    Start-Process -FilePath $edge -ArgumentList "--app=$address"
} else {
    Start-Process $address
}
