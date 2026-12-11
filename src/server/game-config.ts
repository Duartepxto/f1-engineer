// Liga a telemetria UDP no ficheiro de definições do F1 25 (com o jogo fechado).
// Faz uma cópia de segurança antes de alterar e só mexe no elemento <udp .../>.
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const REL = join('My Games', 'F1 25', 'hardwaresettings', 'hardware_settings_config.xml');

export function findGameConfig(): string | null {
  const home = homedir();
  const candidates = [
    join(home, 'Documents', REL),
    join(home, 'OneDrive', 'Documents', REL),
    join(home, 'OneDrive', 'Documentos', REL),
    join(home, 'Documentos', REL),
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

export interface GameConfigResult { ok: boolean; file: string | null; message: string; before?: string; after?: string }

export function readUdpConfig(): GameConfigResult {
  const file = findGameConfig();
  if (!file) return { ok: false, file: null, message: 'Não encontrei o ficheiro de definições do F1 25. Abre o jogo uma vez e fecha-o, ou configura a telemetria no menu do jogo.' };
  const xml = readFileSync(file, 'utf8');
  const m = xml.match(/<udp\b[^>]*\/>/);
  return m ? { ok: true, file, message: 'Configuração atual', before: m[0] } : { ok: false, file, message: 'O ficheiro não tem a secção de telemetria UDP.' };
}

export function configureGame(opts: { ip: string; port: number; hz: number }): GameConfigResult {
  const file = findGameConfig();
  if (!file) return readUdpConfig();
  const xml = readFileSync(file, 'utf8');
  const m = xml.match(/<udp\b[^>]*\/>/);
  if (!m) return { ok: false, file, message: 'O ficheiro não tem a secção de telemetria UDP. Configura no menu do jogo: Definições → Telemetria.' };
  const set = (tag: string, attr: string, value: string) =>
    new RegExp(`\\s${attr}="[^"]*"`).test(tag) ? tag.replace(new RegExp(`(\\s${attr}=)"[^"]*"`), `$1"${value}"`) : tag.replace(/\s*\/>$/, ` ${attr}="${value}" />`);
  let tag = m[0];
  tag = set(tag, 'enabled', 'true');
  tag = set(tag, 'broadcast', 'false');
  tag = set(tag, 'ip', opts.ip);
  tag = set(tag, 'port', String(opts.port));
  tag = set(tag, 'sendRate', String(opts.hz));
  tag = set(tag, 'format', '2025');
  if (tag === m[0]) return { ok: true, file, message: 'O F1 25 já estava configurado.', before: m[0], after: tag };
  const backup = file + '.f1engineer.bak';
  if (!existsSync(backup)) copyFileSync(file, backup);
  writeFileSync(file, xml.replace(m[0], tag));
  return { ok: true, file, message: 'Telemetria ligada no F1 25. Abre o jogo para aplicar.', before: m[0], after: tag };
}
