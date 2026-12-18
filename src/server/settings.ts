// Definições guardadas num ficheiro JSON na pasta de dados da app.
import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import type { Settings, ProfileLayout } from '../shared/types';
import { DEFAULT_LAYOUTS } from '../shared/layouts';

export function defaultSettings(): Settings {
  return {
    udp: { ip: '127.0.0.1', port: 20777, hz: 60 },
    source: 'live',
    autoProfile: true,
    units: { speed: 'kmh', temp: 'c', pressure: 'psi', fuel: 'kg' },
    deltaRef: 'best',
    appearance: { accent: 'team', density: 'normal', fullscreen: false, animations: true, display: 1, carImage: '' },
    flags: { theme: true, intensity: 'frame', react: { yellow: true, sc: true, vsc: true, red: true, blue: false, rain: true }, sound: true },
    radio: { voice: '', language: 'pt', volume: 80, silentOnHotlap: true, enabled: false },
    ai: { mode: 'local', verbosity: 'normal', shareSetup: false, setupProposals: true, apiKey: '', model: 'claude-opus-5-5' },
    data: { saveTelemetry: true },
    layouts: structuredClone(DEFAULT_LAYOUTS),
    pitLossS: 21.5,
  };
}

/** Junta valores guardados com os predefinidos, para versões novas não partirem ficheiros antigos. */
function merge<T>(base: T, saved: unknown): T {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return (saved ?? base) as T;
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return base;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
    const b = (base as Record<string, unknown>)[k];
    out[k] = b !== undefined && typeof b === 'object' && b !== null && !Array.isArray(b) && k !== 'layouts' ? merge(b, v) : v ?? b;
  }
  if (k_layouts(out)) out.layouts = { ...(base as unknown as Settings).layouts, ...(out.layouts as Record<string, ProfileLayout>) };
  return out as T;
}
const k_layouts = (o: Record<string, unknown>) => typeof o.layouts === 'object' && o.layouts !== null;

export class SettingsStore {
  private file: string;
  value: Settings;
  private listeners = new Set<(s: Settings) => void>();

  constructor(dir: string) {
    mkdirSync(dir, { recursive: true });
    this.file = join(dir, 'settings.json');
    this.value = defaultSettings();
    try {
      this.value = merge(defaultSettings(), JSON.parse(readFileSync(this.file, 'utf8')));
    } catch { /* primeira utilização */ }
  }

  update(patch: Partial<Settings>): Settings {
    this.value = merge(this.value, patch);
    const tmp = this.file + '.tmp';
    writeFileSync(tmp, JSON.stringify(this.value, null, 2));
    renameSync(tmp, this.file);
    for (const l of this.listeners) l(this.value);
    return this.value;
  }

  onChange(fn: (s: Settings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Versão para a interface: a chave da API nunca sai do serviço. */
  public(): Settings {
    return { ...this.value, ai: { ...this.value.ai, apiKey: this.value.ai.apiKey ? '••••' : '' } };
  }
}
