// Pneu como na transmissão: dois arcos na cor do composto e a letra no meio.
import { compound } from '../../shared/f1';

const LETTER: Record<number, string> = { 16: 'S', 17: 'M', 18: 'H', 7: 'I', 8: 'W' };

export function Tyre({ visual, size = 22 }: { visual: number; size?: number }) {
  const c = compound(visual);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={`Pneu ${c.name.toLowerCase()}`} style={{ flex: 'none', display: 'block' }}>
      <circle cx="12" cy="12" r="12" fill="#050508" />
      <g fill="none" stroke={c.color} strokeWidth="2.6">
        <path d="M8.2 3.1A9.7 9.7 0 0 0 8.2 20.9" /><path d="M15.8 3.1A9.7 9.7 0 0 1 15.8 20.9" />
      </g>
      <text x="12" y="16.4" textAnchor="middle" fontSize="12.5" fontWeight="700" fontFamily="Titillium Web" fill="#fff">{LETTER[visual] ?? '?'}</text>
    </svg>
  );
}
