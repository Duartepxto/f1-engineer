// Engenheiro na nuvem (opcional): o Claude interpreta um resumo numérico da sessão
// e responde em frases de rádio. Os números vêm do resumo; o modelo não os inventa.
import Anthropic from '@anthropic-ai/sdk';
import type { TelemetryState } from '../state/telemetry';
import type { Settings } from '../../shared/types';
import { formatLap, compound, ACTUAL_COMPOUNDS } from '../../shared/f1';

const SYSTEM_PT = `És o engenheiro de corrida de um piloto no jogo F1 25, a falar pela rádio.
Responde em português de Portugal, numa ou duas frases curtas de rádio, sem listas nem markdown.
Usa apenas os números do resumo da telemetria. Se um dado não estiver no resumo, diz que não o tens.
Para alterações de setup, propõe no máximo três, com o valor e o motivo, para o piloto testar volta a volta.`;
const SYSTEM_EN = `You are a race engineer talking to your driver over team radio in the game F1 25.
Answer in British English, in one or two short radio sentences, no lists or markdown.
Use only the numbers in the telemetry summary. If something is not in the summary, say you don't have it.
For setup changes, propose at most three, with the value and the reason, for the driver to test lap by lap.`;

export class CloudEngineer {
  private client: Anthropic | null = null;
  private clientKey = '';
  private history: { role: 'user' | 'assistant'; content: string }[] = [];

  constructor(private getSettings: () => Settings) {}

  get enabled(): boolean { return this.getSettings().ai.mode === 'cloud'; }

  private getClient(): Anthropic {
    const key = this.getSettings().ai.apiKey;
    if (!this.client || key !== this.clientKey) {
      // Sem chave nas definições, o SDK usa ANTHROPIC_API_KEY ou o perfil de `ant auth login`.
      this.client = key ? new Anthropic({ apiKey: key, timeout: 20000, maxRetries: 1 }) : new Anthropic({ timeout: 20000, maxRetries: 1 });
      this.clientKey = key;
    }
    return this.client;
  }

  /** Resposta do modelo, ou null para usar a resposta local. */
  async answer(question: string, s: TelemetryState, localAnswer: string): Promise<string | null> {
    if (!this.enabled) return null;
    const st = this.getSettings();
    const summary = summarize(s, st.ai.shareSetup);
    const user = `Resumo da telemetria (calculado pela app):\n${summary}\n\nResposta local já calculada: ${localAnswer}\n\nPergunta do piloto: ${question}`;
    const messages = [...this.history.slice(-8), { role: 'user' as const, content: user }];
    const response = await this.getClient().beta.messages.create({
      model: st.ai.model || 'claude-opus-5-5',
      max_tokens: 2000,
      system: st.radio.language === 'en' ? SYSTEM_EN : SYSTEM_PT,
      output_config: { effort: 'low' },
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      messages,
    } as any);
    if (response.stop_reason === 'refusal') return null;
    const text = response.content.flatMap((b: any) => (b.type === 'text' ? [b.text] : [])).join(' ').trim();
    if (!text) return null;
    this.history.push({ role: 'user', content: `Pergunta: ${question}` }, { role: 'assistant', content: text });
    if (this.history.length > 8) this.history.splice(0, this.history.length - 8);
    return text;
  }
}

export function summarize(s: TelemetryState, shareSetup: boolean): string {
  const info = s.sessionInfo();
  const car = s.carLive();
  const lap = s.lapState();
  const strat = s.strategy();
  const lines: string[] = [];
  if (info) lines.push(`Sessão: ${info.name} em ${info.trackName}, ${info.totalLaps ? `${info.totalLaps} voltas` : `${Math.round(info.timeLeft / 60)} min restantes`}. Pista ${info.trackTemp} °C, ar ${info.airTemp} °C. Bandeira: ${info.flag}.`);
  if (info?.forecast.length) lines.push('Previsão: ' + info.forecast.slice(0, 5).map((f) => `+${f.offsetMin} min chuva ${f.rain}%`).join(', '));
  if (lap) {
    lines.push(`Volta ${lap.num}, P${lap.position} de ${lap.carsOnTrack}. Melhor ${formatLap(lap.bestMs)}, última ${formatLap(lap.lastMs)}. Delta ${lap.deltaMs !== null ? (lap.deltaMs / 1000).toFixed(3) : '—'} s.`);
    if (lap.codeAhead) lines.push(`À frente: ${lap.codeAhead} a ${lap.gapAheadMs !== null ? (lap.gapAheadMs / 1000).toFixed(1) : '—'} s. Atrás: ${lap.codeBehind ?? '—'} a ${lap.gapBehindMs !== null ? (lap.gapBehindMs / 1000).toFixed(1) : '—'} s.`);
  }
  if (car) {
    lines.push(`Pneus ${compound(car.compoundVisual).name} ${ACTUAL_COMPOUNDS[car.compoundActual] ?? ''}, ${car.tyreAge} voltas. Desgaste DE/DD/TE/TD ${car.tyreWear.map((w) => w.toFixed(0)).join('/')}%. Superfície ${car.tyreSurface.join('/')} °C, núcleo ${car.tyreInner.join('/')} °C. Pressões ${car.tyrePressure.map((p) => p.toFixed(1)).join('/')} psi.`);
    lines.push(`Travões ${car.brakeTemp.join('/')} °C. Combustível ${car.fuelKg.toFixed(1)} kg, margem ${car.fuelLapsMargin.toFixed(1)} voltas${car.fuelPerLap ? `, consumo ${car.fuelPerLap.toFixed(2)} kg/volta` : ''}. ERS ${car.ersPct.toFixed(0)}%. Bias ${car.brakeBias}%.`);
    const d = car.damage;
    lines.push(`Danos: asa diant. ${d.fwl}/${d.fwr}%, traseira ${d.rw}%, fundo ${d.floor}%, difusor ${d.diffuser}%, caixa ${d.gearbox}%, motor ${d.engine}%.`);
  }
  if (strat) lines.push(`Estratégia: perda no pit ${strat.effectiveLossS.toFixed(1)} s${strat.rejoinPos ? `, regresso em P${strat.rejoinPos}` : ''}, janela ${strat.windowOpen ? 'aberta' : 'fechada'}${strat.tyreLimitLap ? `, pneus a 70% na volta ${strat.tyreLimitLap}` : ''}.`);
  const laps = s.lapRecords().slice(-5);
  if (laps.length) lines.push('Últimas voltas: ' + laps.map((l) => `V${l.n} ${formatLap(l.timeMs)}${l.valid ? '' : ' (inválida)'}`).join(', '));
  const corners = s.cornerAnalysis().filter((c) => c.deltaMs !== null).sort((a, b) => (b.deltaMs ?? 0) - (a.deltaMs ?? 0)).slice(0, 4);
  if (corners.length) lines.push('Curvas onde perde mais (vs melhor volta): ' + corners.map((c) => `${c.name} ${((c.deltaMs ?? 0) / 1000).toFixed(3)} s, vel. mín. ${c.minSpeed}/${c.refMinSpeed} km/h, balanço ${c.balance}`).join('; '));
  const setup = shareSetup ? s.setupInfo() : null;
  if (setup) lines.push(`Setup: asas ${setup.frontWing}/${setup.rearWing}, diferencial ${setup.onThrottle}/${setup.offThrottle}%, cambagem ${setup.frontCamber.toFixed(2)}/${setup.rearCamber.toFixed(2)}, convergência ${setup.frontToe.toFixed(2)}/${setup.rearToe.toFixed(2)}, suspensão ${setup.frontSuspension}/${setup.rearSuspension}, barras ${setup.frontAntiRollBar}/${setup.rearAntiRollBar}, alturas ${setup.frontRideHeight}/${setup.rearRideHeight}, travões ${setup.brakePressure}% bias ${setup.brakeBias}%, pressões ${setup.tyrePressure.map((p) => p.toFixed(1)).join('/')} psi.`);
  return lines.join('\n');
}
