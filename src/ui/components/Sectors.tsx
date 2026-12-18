import { C } from './common';

interface SectorReading {
  l: string;
  v: string;
  c: string;
  d?: string;
}

const states = new Map([
  [C.purple, ['session', 'Melhor da sessão']],
  [C.green, ['personal', 'Melhor pessoal']],
  [C.yellow, ['slower', 'Acima do melhor pessoal']],
  [C.text, ['current', 'Em curso']],
  [C.line, ['waiting', 'Por iniciar']],
  [C.bad, ['invalid', 'Volta inválida']],
]);

export function Sectors({ readings, invalid, compact = false }: {
  readings: SectorReading[];
  invalid?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={compact ? 'sectors sectors-map' : 'sectors'}>
      {readings.map((reading) => {
        const color = invalid && reading.c !== C.text && reading.c !== C.line ? C.bad : reading.c;
        const [tone, status] = states.get(color)!;
        return (
          <div className="sector" data-tone={tone} key={reading.l} title={status}>
            <span>{reading.l}</span>
            <strong>{reading.v}</strong>
            {!compact && <small>{tone === 'invalid' ? 'Inválida' : reading.d}</small>}
          </div>
        );
      })}
    </div>
  );
}
