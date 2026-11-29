import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SaxesParser } from 'saxes';

const root = fileURLToPath(new URL('../', import.meta.url));
const manual = 'No jogo: ativa UDP, IP 127.0.0.1, porta 20777, formato 2025, 20 Hz e broadcast desligado.';

export function rewriteUdp(xml, port) {
  const found = [];
  const elements = [];
  const parser = new SaxesParser();
  parser.on('doctype', () => { throw new Error('O XML tem uma declaração DOCTYPE inesperada. ' + manual); });
  parser.on('opentag', (tag) => {
    if (tag.name === 'udp' && elements.at(-1) === 'motion') {
      const end = parser.position;
      const start = xml.lastIndexOf('<', end - 1);
      found.push({ start, end, attributes: tag.attributes });
    }
    elements.push(tag.name);
  });
  parser.on('closetag', () => { elements.pop(); });
  parser.write(xml).close();
  if (found.length !== 1) throw new Error('O XML não tem um único bloco motion/udp. ' + manual);

  const { start, end, attributes } = found[0];
  const desired = {
    enabled: 'true', broadcast: 'false', ip: '127.0.0.1', port: String(port), sendRate: '20', format: '2025',
  };
  const edits = Object.entries(desired).filter(([key, next]) => attributes[key] !== next);
  if (!edits.length) return xml;
  const remaining = new Map(edits);
  const opening = xml.slice(start, end);
  let changed = opening.replace(/([^\s=<>/]+)(\s*=\s*)(["'])([\s\S]*?)\3/g, (match, key, eq, quote) => {
    if (!remaining.has(key)) return match;
    const next = remaining.get(key);
    remaining.delete(key);
    return key + eq + quote + next + quote;
  });
  if (remaining.size) {
    const additions = [...remaining].map(([key, next]) => ' ' + key + '="' + next + '"').join('');
    changed = changed.replace(/\s*\/?\>$/, (closing) => additions + closing);
  }
  const result = xml.slice(0, start) + changed + xml.slice(end);
  new SaxesParser().write(result).close();
  return result;
}

function documentsFolder() {
  try {
    const output = execFileSync('reg.exe', [
      'query', 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders', '/v', 'Personal',
    ], { encoding: 'utf8', windowsHide: true, timeout: 4000 });
    const location = output.match(/^\s*Personal\s+REG_(?:EXPAND_)?SZ\s+(.+)$/im)?.[1]?.trim();
    if (location) return location.replace(/%([^%]+)%/g, (match, key) => process.env[key] ?? match);
  } catch { /* Standard Documents is the fallback. */ }
  return join(process.env.USERPROFILE, 'Documents');
}

async function configPath(explicit) {
  if (explicit) return resolve(explicit);
  const games = join(documentsFolder(), 'My Games');
  let entries;
  try { entries = await readdir(games, { withFileTypes: true }); }
  catch (error) { if (error.code !== 'ENOENT') throw error; entries = []; }
  const matches = entries.filter((entry) => entry.isDirectory() && /^F1[ _-]?25(?:\b|[_-])/i.test(entry.name))
    .map((entry) => join(games, entry.name, 'hardwaresettings', 'hardware_settings_config.xml')).filter(existsSync);
  if (matches.length !== 1) {
    throw new Error('Não encontrei um único ficheiro do F1 25. Abre o jogo uma vez e fecha-o. ' + manual);
  }
  return matches[0];
}

function assertGameClosed() {
  const tasks = execFileSync('tasklist.exe', ['/fo', 'csv', '/nh'], {
    encoding: 'utf8', windowsHide: true, timeout: 10000,
  });
  if (/^"F1_25[^"]*\.exe"/im.test(tasks)) throw new Error('Fecha o F1 25 antes de alterar a configuração UDP.');
}

function encodingOf(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { name: 'utf16le', bom: 2 };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { name: 'utf16le', bom: 2, swap: true };
  return { name: 'utf8', bom: bytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) ? 3 : 0 };
}

async function main() {
  if (process.platform !== 'win32') throw new Error('Este configurador é para Windows.');
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || !['--config', '-configpath'].includes(args[0].toLowerCase()))) {
    throw new Error('Uso: Ligar-F1-25.cmd [--config caminho-do-XML]');
  }
  assertGameClosed();
  const path = await configPath(args[1]);
  if (basename(path).toLowerCase() !== 'hardware_settings_config.xml') {
    throw new Error('O caminho tem de apontar para hardware_settings_config.xml.');
  }
  const portable = process.env.F1_CONFIG_INSTALLED === '1' || existsSync(join(root, 'runtime/node.exe'));
  const installedRoot = process.env.F1_INSTALL_ROOT || join(process.env.LOCALAPPDATA, 'F1Engineer');
  const envPath = portable ? join(installedRoot, 'settings.env') : join(root, '.env');
  if (existsSync(envPath)) process.loadEnvFile(envPath);
  const port = Number(process.env.UDP_PORT ?? 20777);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('A porta UDP indicada é inválida.');

  const original = await readFile(path);
  const { name, bom, swap } = encodingOf(original);
  const body = Buffer.from(original.subarray(bom));
  const xml = (swap ? body.swap16() : body).toString(name);
  if (!Buffer.from(xml, name).equals(body)) throw new Error('O XML usa uma codificação inesperada. ' + manual);
  const next = rewriteUdp(xml, port);
  if (next !== xml) {
    const suffix = new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 6);
    const backup = path + '.before-f1-engineer-' + suffix + '.bak';
    const temp = path + '.' + suffix + '.tmp';
    try {
      const output = Buffer.from(next, name);
      if (swap) output.swap16();
      await writeFile(temp, Buffer.concat([original.subarray(0, bom), output]), { flag: 'wx' });
      assertGameClosed();
      if (!(await readFile(path)).equals(original)) throw new Error('O ficheiro mudou durante a edição. Corre o configurador novamente.');
      await writeFile(backup, original, { flag: 'wx' });
      await rename(temp, path);
      console.log('Cópia de segurança: ' + backup);
    } finally { await rm(temp, { force: true }); }
  }
  console.log('UDP configurado: 127.0.0.1:' + port + ' | 2025 | 20 Hz. Abre o jogo e escolhe UDP ao vivo.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
