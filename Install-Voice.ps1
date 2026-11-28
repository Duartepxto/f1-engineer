param([string]$TargetRoot = (Join-Path $PSScriptRoot 'tools'))
$ErrorActionPreference = 'Stop'
$target = Join-Path $TargetRoot 'whisper'
$piperTarget = Join-Path $TargetRoot 'piper'
New-Item -ItemType Directory -Force -Path $target | Out-Null
$scratch = Join-Path ([IO.Path]::GetTempPath()) ('f1-voice-' + [guid]::NewGuid())
New-Item -ItemType Directory -Path $scratch | Out-Null

function Get-VerifiedFile($uri, $filename, $sha256) {
    Write-Host "A transferir $filename"
    $download = Join-Path $scratch $filename
    curl.exe --fail --silent --show-error --location --retry 2 --output $download $uri
    if ($LASTEXITCODE -ne 0) { throw "A transferencia de $filename falhou." }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $download).Hash -ne $sha256) {
        throw "A assinatura SHA256 de $filename nao coincide."
    }
    return $download
}

try {
    $architecture = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString()
    if ($architecture -ne 'X64') { throw 'Este instalador requer Windows x64. Para outra arquitetura define WHISPER_EXE e WHISPER_MODEL.' }
    $exe = Join-Path $target 'whisper-cli.exe'
    if (-not (Test-Path -LiteralPath $exe)) {
        $zip = Get-VerifiedFile 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' 'whisper.zip' 'ecca07b277d943e9b9f4712856a144b857271a6b333104e511e1988e80db582b'
        $unpacked = Join-Path $scratch 'whisper'
        Expand-Archive -LiteralPath $zip -DestinationPath $unpacked
        $source = Get-ChildItem -LiteralPath $unpacked -Recurse -Filter 'whisper-cli.exe' | Select-Object -First 1
        if (-not $source) { throw 'O pacote Whisper nao contem whisper-cli.exe.' }
        Get-ChildItem -LiteralPath $source.DirectoryName -File |
            Where-Object { $_.Extension -eq '.dll' -or $_.Name -eq 'whisper-cli.exe' } |
            Copy-Item -Destination $target -Force
    }
    $model = Join-Path $target 'ggml-small-q5_1.bin'
    if (-not (Test-Path -LiteralPath $model)) {
        $download = Get-VerifiedFile 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin' 'ggml-small-q5_1.bin' 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'
        Move-Item -LiteralPath $download -Destination $model
    }
    $checked = Start-Process -FilePath $exe -ArgumentList '--help' -WindowStyle Hidden -Wait -PassThru -RedirectStandardError (Join-Path $scratch 'whisper-help.txt') -RedirectStandardOutput (Join-Path $scratch 'whisper-stdout.txt')
    if ($checked.ExitCode -ne 0) { throw 'O executavel Whisper nao arrancou.' }

    $piper = Join-Path $piperTarget 'piper.exe'
    if (-not (Test-Path -LiteralPath $piper)) {
        $zip = Get-VerifiedFile 'https://github.com/rhasspy/piper/releases/download/2023.11.14-2/piper_windows_amd64.zip' 'piper.zip' 'f3c58906402b24f3a96d92145f58acba6d86c9b5db896d207f78dc80811efcea'
        $unpacked = Join-Path $scratch 'piper'
        Expand-Archive -LiteralPath $zip -DestinationPath $unpacked
        $source = Get-ChildItem -LiteralPath $unpacked -Recurse -Filter 'piper.exe' | Select-Object -First 1
        if (-not $source) { throw 'O pacote Piper nao contem piper.exe.' }
        New-Item -ItemType Directory -Force -Path $piperTarget | Out-Null
        Get-ChildItem -LiteralPath $source.DirectoryName | Copy-Item -Destination $piperTarget -Recurse -Force
    }

    $voiceRoot = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/en/en_GB/alan/medium/en_GB-alan-medium.onnx'
    $voice = Join-Path $piperTarget 'alan-v1.onnx'
    if (-not (Test-Path -LiteralPath $voice)) {
        Move-Item -LiteralPath (Get-VerifiedFile $voiceRoot 'alan-v1.onnx' '0a309668932205e762801f1efc2736cd4b0120329622adf62be09e56339d3330') -Destination $voice
    }
    if (-not (Test-Path -LiteralPath "$voice.json")) {
        Move-Item -LiteralPath (Get-VerifiedFile "$voiceRoot.json" 'alan-v1.onnx.json' 'c0f0d124e5895c00e7c03b35dcc8287f319a6998a365b182deb5c8e752ee8c1e') -Destination "$voice.json"
    }
    Write-Host 'Whisper e Piper instalados. Reabre as definicoes do F1 Engineer e testa a voz.'
} finally {
    $resolved = (Resolve-Path -LiteralPath $scratch).Path
    $prefix = Join-Path ([IO.Path]::GetTempPath()) 'f1-voice-'
    if ($resolved.StartsWith($prefix, [StringComparison]::OrdinalIgnoreCase)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
