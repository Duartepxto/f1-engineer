param([string]$ConfigPath)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Assert-GameClosed {
    if (Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'F1_25*' }) {
        throw 'Fecha o F1 25 antes de alterar a configuracao UDP.'
    }
}

Assert-GameClosed
if (-not $ConfigPath) {
    $documents = [Environment]::GetFolderPath('MyDocuments')
    $games = Join-Path $documents 'My Games'
    $found = @(Get-ChildItem -LiteralPath $games -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^F1[ _-]?25(?:\b|[_-])' } |
        ForEach-Object { Join-Path $_.FullName 'hardwaresettings/hardware_settings_config.xml' } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf })
    if ($found.Count -ne 1) {
        throw 'Abre o F1 25 uma vez e fecha-o. Se o ficheiro nao for encontrado, ativa UDP manualmente: 127.0.0.1, porta 20777, formato 2025, 20 Hz e broadcast desligado.'
    }
    $ConfigPath = $found[0]
}
$file = Get-Item -LiteralPath $ConfigPath
if ($file.PSIsContainer -or $file.Name -ne 'hardware_settings_config.xml') {
    throw 'O caminho tem de apontar para hardware_settings_config.xml.'
}
$port = $env:UDP_PORT
if (-not $port) {
    $settings = Join-Path $root '.env'
    if (Test-Path -LiteralPath (Join-Path $root 'runtime/node.exe')) {
        $install = if ($env:F1_INSTALL_ROOT) { $env:F1_INSTALL_ROOT } else { Join-Path $env:LOCALAPPDATA 'F1Engineer' }
        $settings = Join-Path $install 'settings.env'
    }
    $line = Get-Content -LiteralPath $settings -ErrorAction SilentlyContinue |
        Select-String '^\s*UDP_PORT\s*=\s*["'']?(\d+)["'']?\s*(?:#.*)?$' | Select-Object -Last 1
    $port = if ($line) { $line.Matches[0].Groups[1].Value } else { '20777' }
}
$portNumber = 0
if (-not [int]::TryParse($port, [ref]$portNumber) -or $portNumber -lt 1 -or $portNumber -gt 65535) {
    throw 'A porta UDP indicada e invalida.'
}
$xml = [System.Xml.XmlDocument]::new()
$xml.PreserveWhitespace = $true
$readerSettings = [System.Xml.XmlReaderSettings]::new()
$readerSettings.DtdProcessing = [System.Xml.DtdProcessing]::Prohibit
$reader = [System.Xml.XmlReader]::Create($file.FullName, $readerSettings)
try { $xml.Load($reader) } finally { $reader.Dispose() }
$matches = $xml.SelectNodes('//motion/udp')
if ($matches.Count -ne 1) { throw 'A configuracao nao tem um bloco motion/udp inequivoco. Usa as definicoes dentro do jogo.' }
$udp = $matches[0]
$settings = [ordered]@{ enabled = 'true'; broadcast = 'false'; ip = '127.0.0.1'; port = [string]$portNumber; sendRate = '20'; format = '2025' }
$changed = $false
foreach ($key in $settings.Keys) {
    if ($udp.GetAttribute($key) -cne $settings[$key]) {
        $udp.SetAttribute($key, $settings[$key])
        $changed = $true
    }
}
if ($changed) {
    $suffix = (Get-Date).ToString('yyyyMMdd-HHmmss-fff') + '-' + [guid]::NewGuid().ToString('N').Substring(0, 6)
    $backup = $file.FullName + '.before-f1-engineer-' + $suffix + '.bak'
    $temp = $file.FullName + '.' + $suffix + '.tmp'
    try {
        $xml.Save($temp)
        Assert-GameClosed
        [IO.File]::Replace($temp, $file.FullName, $backup)
        Write-Host "Copia de seguranca: $backup"
    } finally {
        if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp }
    }
}
Write-Host "UDP configurado: 127.0.0.1:$portNumber | 2025 | 20 Hz. Abre o jogo e escolhe UDP ao vivo no F1 Engineer."
