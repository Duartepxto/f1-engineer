// Catálogo de widgets e layouts predefinidos (grelha 24 × 16), tal como no design.
import type { ProfileLayout, WidgetType, WidgetPlacement } from './types';
import type { SessionKind } from './f1';

export interface WidgetMeta { name: string; source: string; variants: string[]; data: string[] }

export const CATALOG: Record<WidgetType, WidgetMeta> = {
  tower: { name: 'Classificação', source: 'Lap Data, Participants', variants: ['Completa (20 pilotos)', 'Só à minha volta (±3)'], data: ['Intervalo', 'Gap ao líder', 'Pneu e idade', 'Etiquetas DRS e PIT'] },
  map: { name: 'Mapa e mini-setores', source: 'Motion, Lap Data', variants: ['Mini-setores', 'Setores', 'Só traçado'], data: ['Rivais', 'Bandeiras por zona', 'Tempos de setor', 'Zonas de DRS'] },
  laps: { name: 'Tempos de volta', source: 'Lap Data, Session History', variants: ['Completo', 'Só volta atual'], data: ['Setores', 'Últimas 5 voltas', 'Validade', 'Melhor pessoal'] },
  delta: { name: 'Delta', source: 'calculado pela app', variants: ['Barra e número', 'Só número'], data: ['Previsão de volta', 'Referência: melhor volta', 'Referência: volta anterior'] },
  dash: { name: 'Mostrador', source: 'Car Telemetry', variants: ['Volante F1', 'Minimal'], data: ['LEDs de rotação', 'DRS', 'Modo ERS', 'Bias e diferencial'] },
  trace: { name: 'Inputs ao vivo', source: 'Car Telemetry', variants: ['3 canais', 'Só pedais'], data: ['Acelerador', 'Travão', 'Volante'] },
  tyres: { name: 'Pneus e travões', source: 'Car Telemetry, Car Damage', variants: ['Completo', 'Compacto'], data: ['Temperatura de superfície', 'Temperatura do núcleo', 'Temperatura dos travões', 'Pressão', 'Desgaste'] },
  energy: { name: 'ERS', source: 'Car Status', variants: ['Completo', 'Só barra'], data: ['Bateria', 'Modo de uso', 'Recolhido', 'Usado na volta'] },
  fuel: { name: 'Combustível', source: 'Car Status', variants: ['Completo', 'Só margem'], data: ['Quilos no depósito', 'Margem em voltas', 'Consumo por volta'] },
  strategy: { name: 'Estratégia', source: 'Session', variants: ['Linha de stints'], data: ['Janela de box', 'Perda no pit', 'Posição de regresso'] },
  radio: { name: 'Engenheiro IA', source: 'Toda a telemetria', variants: ['Última mensagem', 'Histórico'], data: ['Sugestões com botões', 'Transcrição de voz'] },
  session: { name: 'Relógio da sessão', source: 'Session', variants: ['Grande', 'Compacto'], data: ['Tempo restante', 'Voltas', 'Programa do treino'] },
  weather: { name: 'Meteorologia', source: 'Session', variants: ['Previsão', 'Só agora'], data: ['Temperaturas', 'Previsão até 60 min', 'Probabilidade de chuva'] },
  compare: { name: 'Telemetria vs referência', source: 'Car Telemetry', variants: ['5 canais', 'Só velocidade'], data: ['Velocidade', 'Acelerador', 'Travão', 'Mudança', 'Delta'] },
  gforce: { name: 'Forças G', source: 'Motion', variants: ['Círculo', 'Só números'], data: ['Rasto de 2 s', 'Pico'] },
  pu: { name: 'Unidade motriz', source: 'Car Damage, Car Telemetry', variants: ['Lista'], data: ['Desgaste por componente', 'Temperatura do motor', 'Dano no motor'] },
  damage: { name: 'Danos', source: 'Car Damage', variants: ['Carro e lista', 'Só lista'], data: ['Asas', 'Fundo e difusor', 'Falhas de DRS e ERS'] },
  tyreWear: { name: 'Desgaste dos pneus', source: 'Car Damage', variants: ['Gráfico do stint', 'Só números'], data: ['Projeção até ao limite', 'Janela de box', 'Taxa por volta'] },
  tyreTemp: { name: 'Temperatura dos pneus', source: 'Car Telemetry', variants: ['Superfície', 'Núcleo'], data: ['Janela 85–105 °C', 'Máximo da volta'] },
  brakeTemp: { name: 'Temperatura dos travões', source: 'Car Telemetry', variants: ['Volta atual'], data: ['Janela 400–1000 °C', 'Picos por travagem'] },
  tyreSets: { name: 'Jogos de pneus', source: 'Tyre Sets', variants: ['Lista'], data: ['Desgaste por jogo', 'Novos e usados'] },
  pace: { name: 'Ritmo e degradação', source: 'Lap Data (calculado)', variants: ['Stint atual', 'Corrida inteira'], data: ['Correção do combustível', 'Comparar com rival'] },
  gaps: { name: 'Gaps', source: 'Lap Data', variants: ['Frente e trás', 'Só carro da frente'], data: ['Zona de DRS', 'Previsão de alcance'] },
  corners: { name: 'Análise por curva', source: 'calculado pela app', variants: ['Tabela'], data: ['Velocidade mínima', 'Ponto de travagem', 'Tempo por curva', 'Balanço'] },
  slip: { name: 'Escorregamento das rodas', source: 'Motion Ex', variants: ['Traseiras', 'Quatro rodas'], data: ['Rácio', 'Ângulo', 'Limite de patinagem'] },
  aero: { name: 'Altura ao solo', source: 'Motion Ex', variants: ['Frente e traseira'], data: ['Rake', 'Mínimos da volta', 'Limite do fundo'] },
  ersLap: { name: 'ERS por volta', source: 'Car Status', variants: ['Barras'], data: ['Usada', 'Recuperada', 'Limite 4 MJ'] },
};

export const CATEGORIES: [string, WidgetType[]][] = [
  ['TEMPO E VOLTA', ['laps', 'delta', 'session', 'compare', 'corners', 'pace']],
  ['CARRO E CONDUÇÃO', ['dash', 'trace', 'gforce', 'slip', 'aero']],
  ['PNEUS E TRAVÕES', ['tyres', 'tyreWear', 'tyreTemp', 'brakeTemp', 'tyreSets']],
  ['ENERGIA E MOTOR', ['energy', 'ersLap', 'fuel', 'pu', 'damage']],
  ['CORRIDA', ['tower', 'map', 'gaps', 'strategy']],
  ['AMBIENTE E RÁDIO', ['weather', 'radio']],
];

export const PROFILE_NAMES: Record<SessionKind, string> = { treinos: 'Treinos', quali: 'Qualificação', corrida: 'Corrida' };
export const PROFILE_SESSIONS: Record<SessionKind, string[]> = {
  treinos: ['Treino livre 1', 'Treino livre 2', 'Treino livre 3', 'Treino curto'],
  quali: ['Q1', 'Q2', 'Q3', 'Sprint Shootout', 'Qualificação única', 'Contrarrelógio'],
  corrida: ['Corrida', 'Sprint'],
};

type Row = [WidgetType, number, number, number, number];
const place = (rows: Row[]): WidgetPlacement[] => rows.map(([type, x, y, w, h]) => ({ id: type, type, x, y, w, h }));
const profile = (rows: Row[]): ProfileLayout => ({ widgets: place(rows), themeOnFlags: true, showFlagBar: true, voice: true, hideHeaders: false });

export const DEFAULT_LAYOUTS: Record<SessionKind, ProfileLayout> = {
  corrida: profile([['tower', 0, 0, 5, 16], ['dash', 5, 0, 12, 4], ['delta', 5, 4, 12, 2], ['map', 5, 6, 7, 10], ['laps', 12, 6, 5, 6], ['tyreWear', 12, 12, 5, 4], ['tyres', 17, 0, 7, 7], ['energy', 17, 7, 4, 3], ['fuel', 21, 7, 3, 3], ['strategy', 17, 10, 7, 3], ['radio', 17, 13, 7, 3]]),
  quali: profile([['session', 0, 0, 8, 2], ['delta', 8, 0, 16, 2], ['laps', 0, 2, 8, 7], ['map', 8, 2, 8, 7], ['dash', 16, 2, 8, 7], ['compare', 0, 9, 16, 7], ['tyres', 16, 9, 8, 7]]),
  treinos: profile([['session', 0, 0, 8, 2], ['laps', 0, 2, 8, 7], ['tyres', 0, 9, 8, 7], ['delta', 8, 0, 16, 2], ['compare', 8, 2, 16, 7], ['tyreTemp', 8, 9, 8, 7], ['corners', 16, 9, 8, 7]]),
};
