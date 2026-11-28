import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cp, mkdir, open, readFile, rename, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../package.json' with { type: 'json' };

const { version } = manifest;
const source = fileURLToPath(new URL('../', import.meta.url));
const flags = new Set(process.argv.slice(2));
const home = resolve(process.env.F1_INSTALL_ROOT || join(process.env.LOCALAPPDATA, 'F1Engineer'));
const releases = join(home, 'releases');
const installed = join(releases, version);
const data = join(home, 'data');
const appFiles = [
  'public', 'server', 'node_modules', 'runtime', 'package.json', 'package-lock.json',
  'scripts/launch-windows.mjs', 'scripts/Configure-F1.ps1', 'Start-F1-Engineer.cmd',
  'Setup-Radio.cmd', 'Install-Voice.ps1', 'Ligar-F1-25.cmd', 'README.md',
];

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', windowsHide: true, ...options });
  if (result.error) throw result.error;
  return result.status === 0;
}

async function install() {
  if (process.platform !== 'win32' || process.arch !== 'x64' ||
      /^ARM/i.test(process.env.PROCESSOR_ARCHITEW6432 ?? process.env.PROCESSOR_ARCHITECTURE ?? '')) {
    throw new Error('Este pacote requer Windows x64.');
  }
  if (!existsSync(join(source, 'runtime/node.exe'))) throw new Error('Extrai todos os ficheiros do pacote Windows.');
  await mkdir(releases, { recursive: true });
  await mkdir(data, { recursive: true });
  if (!existsSync(installed)) {
    const stage = join(releases, version + '.' + randomUUID() + '.installing');
    await mkdir(join(stage, 'scripts'), { recursive: true });
    for (const entry of appFiles) {
      const from = join(source, entry);
      const to = join(stage, entry);
      // New local script files are written as bytes without carrying ZIP stream metadata.
      if (/\.(?:cmd|ps1|mjs|md|json)$/.test(entry)) await writeFile(to, await readFile(from));
      else await cp(from, to, { recursive: true, errorOnExist: true, force: false });
    }
    await rename(stage, installed);
  }
  const settings = await open(join(home, 'settings.env'), 'a');
  await settings.close();
  console.log('App instalada em ' + installed);

  if (!flags.has('--no-shortcut')) {
    const shortcut = [
      '$shell = New-Object -ComObject WScript.Shell',
      '$link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath("DesktopDirectory")) "F1 Engineer.lnk"))',
      '$link.TargetPath = $env:F1_SHORTCUT_TARGET',
      '$link.WorkingDirectory = $env:F1_SHORTCUT_FOLDER',
      '$link.Description = "F1 Engineer"',
      '$link.Save()',
    ].join('\n');
    const linked = run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', shortcut], {
      env: { ...process.env, F1_SHORTCUT_TARGET: join(installed, 'Start-F1-Engineer.cmd'), F1_SHORTCUT_FOLDER: installed },
    });
    if (linked) console.log('Atalho F1 Engineer criado no Ambiente de Trabalho.');
    else console.log('Abre Start-F1-Engineer.cmd diretamente na pasta da app.');
  }
  if (!flags.has('--skip-voice')) {
    console.log('A preparar o rádio local. Primeira instalação: cerca de 285 MB.');
    if (!run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'RemoteSigned', '-File',
      join(installed, 'Install-Voice.ps1'), '-TargetRoot', data])) {
      console.log('A instalação do rádio pode ser retomada com Setup-Radio.cmd.');
    }
  }
  console.log('Com o jogo fechado, abre Ligar-F1-25.cmd para configurar o UDP.');
  if (!flags.has('--no-launch')) {
    const args = [join(installed, 'scripts/launch-windows.mjs')];
    if (flags.has('--no-browser')) args.push('--no-browser');
    if (!run(join(installed, 'runtime/node.exe'), args, { env: { ...process.env, F1_INSTALL_ROOT: home } })) process.exitCode = 1;
  }
}

install().catch((error) => { console.error(error.message); process.exitCode = 1; });
