// Tabelas de apoio do F1 25 (identificadores da especificação UDP 2025).

export const TRACKS: Record<number, { name: string; short: string; country: string }> = {
  0: { name: 'Albert Park', short: 'MEL', country: 'Austrália' },
  2: { name: 'Xangai', short: 'SHA', country: 'China' },
  3: { name: 'Sakhir', short: 'BHR', country: 'Bahrein' },
  4: { name: 'Barcelona-Catalunya', short: 'BAR', country: 'Espanha' },
  5: { name: 'Mónaco', short: 'MON', country: 'Mónaco' },
  6: { name: 'Montreal', short: 'CAN', country: 'Canadá' },
  7: { name: 'Silverstone', short: 'GBR', country: 'Reino Unido' },
  9: { name: 'Hungaroring', short: 'HUN', country: 'Hungria' },
  10: { name: 'Spa-Francorchamps', short: 'SPA', country: 'Bélgica' },
  11: { name: 'Monza', short: 'MZA', country: 'Itália' },
  12: { name: 'Marina Bay', short: 'SIN', country: 'Singapura' },
  13: { name: 'Suzuka', short: 'SUZ', country: 'Japão' },
  14: { name: 'Yas Marina', short: 'ABU', country: 'Abu Dhabi' },
  15: { name: 'COTA', short: 'USA', country: 'Estados Unidos' },
  16: { name: 'Interlagos', short: 'BRA', country: 'Brasil' },
  17: { name: 'Red Bull Ring', short: 'AUT', country: 'Áustria' },
  19: { name: 'Hermanos Rodríguez', short: 'MEX', country: 'México' },
  20: { name: 'Baku', short: 'AZE', country: 'Azerbaijão' },
  26: { name: 'Zandvoort', short: 'NED', country: 'Países Baixos' },
  27: { name: 'Imola', short: 'IMO', country: 'Itália' },
  29: { name: 'Jeddah', short: 'SAU', country: 'Arábia Saudita' },
  30: { name: 'Miami', short: 'MIA', country: 'Estados Unidos' },
  31: { name: 'Las Vegas', short: 'LVG', country: 'Estados Unidos' },
  32: { name: 'Lusail', short: 'QAT', country: 'Catar' },
  39: { name: 'Silverstone (inverso)', short: 'GBR', country: 'Reino Unido' },
  40: { name: 'Red Bull Ring (inverso)', short: 'AUT', country: 'Áustria' },
  41: { name: 'Zandvoort (inverso)', short: 'NED', country: 'Países Baixos' },
};

export type SessionKind = 'treinos' | 'quali' | 'corrida';

export function sessionKind(type: number): SessionKind {
  if (type >= 5 && type <= 14) return 'quali';
  if (type >= 15 && type <= 17) return 'corrida';
  if (type === 18) return 'quali'; // contrarrelógio usa o perfil de volta lançada
  return 'treinos';
}

export const SESSION_NAMES: Record<number, string> = {
  0: 'Sessão', 1: 'Treino Livre 1', 2: 'Treino Livre 2', 3: 'Treino Livre 3', 4: 'Treino curto',
  5: 'Q1', 6: 'Q2', 7: 'Q3', 8: 'Qualificação curta', 9: 'Qualificação a uma volta',
  10: 'Sprint Shootout 1', 11: 'Sprint Shootout 2', 12: 'Sprint Shootout 3', 13: 'Sprint Shootout curto',
  14: 'Sprint Shootout a uma volta', 15: 'Corrida', 16: 'Corrida 2', 17: 'Corrida 3', 18: 'Contrarrelógio',
};

export interface Team { name: string; short: string; color: string }
const TEAM_LIST: Team[] = [
  { name: 'Mercedes', short: 'MER', color: '#27f4d2' },
  { name: 'Ferrari', short: 'FER', color: '#e8002d' },
  { name: 'Red Bull Racing', short: 'RBR', color: '#3671c6' },
  { name: 'Williams', short: 'WIL', color: '#64c4ff' },
  { name: 'Aston Martin', short: 'AMR', color: '#229971' },
  { name: 'Alpine', short: 'ALP', color: '#ff87bc' },
  { name: 'Racing Bulls', short: 'RB', color: '#6692ff' },
  { name: 'Haas', short: 'HAA', color: '#b6babd' },
  { name: 'McLaren', short: 'MCL', color: '#ff8000' },
  { name: 'Sauber', short: 'SAU', color: '#52e252' },
];

export function team(teamId: number): Team {
  if (teamId >= 0 && teamId <= 9) return TEAM_LIST[teamId];
  if (teamId >= 185 && teamId <= 194) return TEAM_LIST[teamId - 185];
  if (teamId === 104) return { name: 'My Team', short: 'MYT', color: '#e10600' };
  if (teamId === 41) return { name: 'F1 Genérico', short: 'GEN', color: '#9a9ab0' };
  return { name: 'Equipa ' + teamId, short: 'T' + teamId, color: '#9a9ab0' };
}

/** Composto visual: 16 macio, 17 médio, 18 duro, 7 intermédio, 8 chuva. */
export const VISUAL_COMPOUNDS: Record<number, { name: string; letter: string; color: string }> = {
  16: { name: 'Macio', letter: 'M', color: '#ff3b3b' },
  17: { name: 'Médio', letter: 'M', color: '#ffe600' },
  18: { name: 'Duro', letter: 'D', color: '#f2f2f7' },
  7: { name: 'Intermédio', letter: 'I', color: '#00d85a' },
  8: { name: 'Chuva', letter: 'C', color: '#3aa0ff' },
};
export function compound(visual: number) {
  return VISUAL_COMPOUNDS[visual] ?? { name: '—', letter: '?', color: '#5a5a72' };
}
// Letras em inglês, como na TV (S/M/H/I/W), usadas na torre de posições.
export const COMPOUND_TV: Record<number, string> = { 16: 'S', 17: 'M', 18: 'H', 7: 'I', 8: 'W' };

export const ACTUAL_COMPOUNDS: Record<number, string> = {
  16: 'C5', 17: 'C4', 18: 'C3', 19: 'C2', 20: 'C1', 21: 'C0', 22: 'C6', 7: 'Inter', 8: 'Chuva',
};

export const WEATHER: Record<number, { name: string; icon: string }> = {
  0: { name: 'Céu limpo', icon: 'sun' }, 1: { name: 'Pouco nublado', icon: 'cloud-sun' },
  2: { name: 'Nublado', icon: 'cloud' }, 3: { name: 'Chuva fraca', icon: 'rain' },
  4: { name: 'Chuva forte', icon: 'rain-heavy' }, 5: { name: 'Tempestade', icon: 'storm' },
};

export const FUEL_MIX = ['Pobre', 'Normal', 'Rica', 'Máxima'];
export const ERS_MODE = ['Nenhum', 'Médio', 'Volta rápida', 'Ultrapassar'];

/** Nome curto de três letras a partir do nome do piloto. */
export function driverCode(name: string): string {
  const clean = name.trim();
  if (!clean) return '---';
  const parts = clean.split(/\s+/);
  const last = parts[parts.length - 1];
  return last.normalize('NFD').replace(/[̀-ͯ]/g, '').slice(0, 3).toUpperCase();
}

/**
 * Quem vai em cada carro. Online, o jogo envia "Player" por quem não partilha o nome:
 * em vez de vários "PLA" iguais, mostra-se o número do carro (ou a posição na lista, se o número faltar ou se repetir).
 */
export function driverIdentity(list: readonly { name: string; raceNumber: number; teamId: number }[], i: number, playerIdx: number): { code: string; name: string } {
  const p = list[i];
  if (!p) return { code: '---', name: '' };
  const hidden = (name: string) => /^(player|jogador)?([\s_#-]*\d*)$/i.test(name.trim());
  if (!hidden(p.name)) return { code: driverCode(p.name), name: p.name.trim() };
  if (i === playerIdx) return { code: 'EU', name: 'Eu' };
  const unique = p.raceNumber > 0 && !list.some((o, k) => k !== i && k !== playerIdx && hidden(o.name) && o.raceNumber === p.raceNumber);
  return unique ? { code: `#${p.raceNumber}`, name: `${team(p.teamId).name} #${p.raceNumber}` } : { code: `C${i + 1}`, name: `${team(p.teamId).name} · carro ${i + 1}` };
}

export const formatLap = (ms: number | null | undefined): string => {
  if (!ms || ms <= 0) return '—';
  const m = Math.floor(ms / 60000);
  const s = (ms % 60000) / 1000;
  return m > 0 ? `${m}:${s.toFixed(3).padStart(6, '0')}` : s.toFixed(3);
};

export const formatSector = (ms: number | null | undefined): string => (!ms || ms <= 0 ? '—' : (ms / 1000).toFixed(3));

export const formatGap = (ms: number | null | undefined): string => {
  if (ms === null || ms === undefined) return '—';
  return (ms >= 0 ? '+' : '−') + (Math.abs(ms) / 1000).toFixed(3);
};
