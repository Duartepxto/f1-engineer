import { createHash, randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createReadStream, createWriteStream } from 'node:fs';
import { cp, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import manifest from '../package.json' with { type: 'json' };

const { version } = manifest;
const root = fileURLToPath(new URL('../', import.meta.url));
const cache = join(root, 'tools/release-cache');
const output = join(root, 'tools/release');
const udpFixOnly = process.argv.includes('--udp-fix-only');
const name = udpFixOnly ? 'F1-Engineer-UDP-Hotfix' : 'F1-Engineer-' + version + '-Windows-x64';
const stageParent = join(cache, randomUUID());
const stage = join(stageParent, name);
const nodeVersion = '24.22.3';
const openCodeVersion = '2.4.2';

async function digest(path, algorithm, encoding) {
  const hash = createHash(algorithm);
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest(encoding);
}

async function cached(url, filename, algorithm, expected, encoding = 'hex') {
  const path = join(cache, filename);
  if (await digest(path, algorithm, encoding).catch(() => '') === expected) return path;
  console.log('A obter ' + filename);
  const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!response.ok || !response.body) throw new Error('Download falhou: ' + filename + ' (' + response.status + ')');
  const temp = path + '.' + randomUUID() + '.part';
  try {
    await pipeline(Readable.fromWeb(response.body), createWriteStream(temp, { flags: 'wx' }));
    if (await digest(temp, algorithm, encoding) !== expected) throw new Error('Checksum inválido: ' + filename);
    await rename(temp, path);
    return path;
  } finally { await rm(temp, { force: true }); }
}

function run(command, args, cwd = root, env = process.env) {
  const result = spawnSync(command, args, { stdio: 'inherit', windowsHide: true, cwd, env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(command + ' terminou com código ' + result.status);
}

async function build() {
  await mkdir(stage, { recursive: true });
  await mkdir(output, { recursive: true });
  await mkdir(join(stage, 'scripts'), { recursive: true });
  await mkdir(join(stage, 'node_modules'), { recursive: true });
  await cp(join(root, 'Ligar-F1-25.cmd'), join(stage, 'Ligar-F1-25.cmd'));
  await cp(join(root, 'scripts/configure-f1.mjs'), join(stage, 'scripts/configure-f1.mjs'));
  for (const dependency of ['saxes', 'xmlchars']) {
    await cp(join(root, 'node_modules', dependency), join(stage, 'node_modules', dependency), { recursive: true });
  }
  if (udpFixOnly) {
    await writeFile(join(stage, 'LE-ME.txt'), [
      'Correcao do configurador UDP do F1 Engineer',
      '',
      '1. Extrai o ZIP inteiro para uma pasta.',
      '2. Fecha o F1 25 e abre Ligar-F1-25.cmd nessa pasta.',
      '3. Abre o jogo, entra numa sessao e escolhe UDP ao vivo na app.',
      '',
      'A correcao usa o Node.js da app ja instalada. Guarda o XML original ao lado do ficheiro do jogo.',
      'Podes continuar a abrir a app atual pelo atalho F1 Engineer.',
      '',
    ].join('\r\n'));
    return;
  }
  const archives = await Promise.all([
    cached('https://nodejs.org/dist/v' + nodeVersion + '/node-v' + nodeVersion + '-win-x64.zip',
      'node-v' + nodeVersion + '-win-x64.zip', 'sha256', 'e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f'),
    cached('https://registry.npmjs.org/@opencode/cli-windows-x64-baseline/-/cli-windows-x64-baseline-' + openCodeVersion + '.tgz',
      'opencode-windows-x64-baseline-' + openCodeVersion + '.tgz', 'sha512',
      'j/vMPQ0g7DOemDv1s1cFva9KNfek1NTPJvNASB5h4KOrvCSldT0VDaCXHlYCcYP4jZXO3oEU3ZFvnVYvT3VPbg==', 'base64'),
  ]);
  const files = ['public', 'server', 'package.json', 'package-lock.json',
    'Install-F1-Engineer.cmd', 'Install-Voice.ps1', 'Start-F1-Engineer.cmd', 'Setup-Radio.cmd',
    'README.md'];
  await Promise.all(files.map((entry) => cp(join(root, entry), join(stage, entry), { recursive: true })));
  await mkdir(join(stage, 'scripts'), { recursive: true });
  for (const script of ['launch-windows.mjs', 'install-windows.mjs']) {
    await cp(join(root, 'scripts', script), join(stage, 'scripts', script));
  }
  const html = await readFile(join(stage, 'public/index.html'), 'utf8');
  const iconNames = new Set([...html.matchAll(/data-icon="([a-z0-9-]+)"/g)].map((match) => match[1]));
  for (const icon of ['activity', 'minimize', 'maximize', 'volume-x', 'volume-2']) iconNames.add(icon);
  const assets = [
    '@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
    '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
    '@fontsource-variable/inter/LICENSE', '@fontsource/ibm-plex-mono/LICENSE', 'lucide-static/LICENSE',
    ...Array.from(iconNames, (icon) => 'lucide-static/icons/' + icon + '.svg'),
  ];
  for (const file of assets) {
    const destination = join(stage, 'node_modules', file);
    await mkdir(dirname(destination), { recursive: true });
    await cp(join(root, 'node_modules', file), destination);
  }

  const unpackedNode = join(stageParent, 'node');
  const unpackedOpenCode = join(stageParent, 'opencode');
  await Promise.all([unpackedNode, unpackedOpenCode, join(stage, 'runtime/opencode')].map((path) => mkdir(path, { recursive: true })));
  const nodeEntry = 'node-v' + nodeVersion + '-win-x64';
  run('tar.exe', ['-xf', archives[0], '-C', unpackedNode, nodeEntry + '/node.exe', nodeEntry + '/LICENSE']);
  run('tar.exe', ['-xf', archives[1], '-C', unpackedOpenCode]);
  const nodeBundle = join(unpackedNode, nodeEntry);
  await cp(join(nodeBundle, 'node.exe'), join(stage, 'runtime/node.exe'));
  await cp(join(nodeBundle, 'LICENSE'), join(stage, 'runtime/Node-LICENSE.txt'));
  await cp(join(unpackedOpenCode, 'package/bin/opencode.exe'), join(stage, 'runtime/opencode/opencode.exe'));
  try {
    await cp(join(unpackedOpenCode, 'package/LICENSE'), join(stage, 'runtime/opencode/LICENSE'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const license = await fetch('https://raw.githubusercontent.com/anomalyco/opencode/v' + openCodeVersion + '/LICENSE', { signal: AbortSignal.timeout(12000) });
    if (!license.ok) throw new Error('Licença do OpenCode indisponível: ' + license.status);
    await writeFile(join(stage, 'runtime/opencode/LICENSE'), await license.text());
  }
  await writeFile(join(stage, 'INSTALAR.txt'), [
    'F1 Engineer ' + version + ' (Windows x64)',
    '',
    '1. Extrai todos os ficheiros deste ZIP.',
    '2. Abre Install-F1-Engineer.cmd. O atalho aparece no Ambiente de Trabalho.',
    '3. Com o F1 25 fechado, abre Ligar-F1-25.cmd para configurar o UDP local.',
    '   Se for a primeira vez que abres o jogo, arranca-o uma vez e fecha-o antes.',
    '4. Abre o jogo, entra numa sessao e escolhe UDP ao vivo no F1 Engineer.',
    '5. Nas Definicoes, usa Testar voz. O Big Pickle pode ser ativado no mesmo menu.',
    '',
    'A primeira instalacao da voz descarrega cerca de 285 MB. Depois funciona offline.',
    'Podes repetir Setup-Radio.cmd se a transferencia for interrompida.',
    'Manual UDP: 127.0.0.1, porta 20777, formato 2025, 20 Hz, broadcast desligado.',
    'O OpenCode gratuito pode ter limites. O engenheiro local continua disponivel.',
    '',
  ].join('\r\n'));
}

async function pack() {
  const zip = join(output, name + '.zip');
  const tempZip = zip + '.' + randomUUID() + '.part';
  try {
    run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', [
      '$ErrorActionPreference = "Stop"',
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      '[IO.Compression.ZipFile]::CreateFromDirectory($env:F1_BUILD_SOURCE, $env:F1_BUILD_OUTPUT, [IO.Compression.CompressionLevel]::Fastest, $true)',
    ].join('\n')], root, { ...process.env, F1_BUILD_SOURCE: stage, F1_BUILD_OUTPUT: tempZip });
    await rename(tempZip, zip);
  } finally { await rm(tempZip, { force: true }); }
  const sha = await digest(zip, 'sha256', 'hex');
  await writeFile(zip + '.sha256', sha + '  ' + name + '.zip\n');
  console.log(zip);
}

try {
  await build();
  await pack();
} finally {
  const stagePath = resolve(stageParent);
  if (dirname(stagePath) === resolve(cache)) await rm(stagePath, { recursive: true, force: true });
}
