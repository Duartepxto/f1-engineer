// Carro de F1 visto de cima, à escala (5,6 m × 2,0 m), com cores por peça.
export interface CarTopProps {
  w: number; h: number; img?: string;
  body?: string; helmet?: string; fwl?: string; fwr?: string; rw?: string; floor?: string; diff?: string;
  spl?: string; spr?: string; tfl?: string; tfr?: string; trl?: string; trr?: string;
}

const G = '#7a7a92';

export function CarTop(p: CarTopProps) {
  const v = {
    body: p.body ?? G, helmet: p.helmet ?? '#e10600', fwl: p.fwl ?? G, fwr: p.fwr ?? G, rw: p.rw ?? G, floor: p.floor ?? '#4a4a5e',
    diff: p.diff ?? '#5e5e74', spl: p.spl ?? '#6c6c84', spr: p.spr ?? '#6c6c84', tfl: p.tfl ?? '#2a2a36', tfr: p.tfr ?? '#2a2a36',
    trl: p.trl ?? '#2a2a36', trr: p.trr ?? '#2a2a36',
  };
  const img = (p.img ?? '').trim();
  if (img) {
    const pct = (a: number, b: number) => `${((a / b) * 100).toFixed(2)}%`;
    const box = (x: number, y: number, ww: number, hh: number, c: string) => ({ left: pct(x + 4, 208), top: pct(y, 562), width: pct(ww, 208), height: pct(hh, 562), background: c });
    const boxes = [box(0, 72, 30, 72, v.tfl), box(170, 72, 30, 72, v.tfr), box(0, 429, 40, 72, v.trl), box(160, 429, 40, 72, v.trr)];
    return (
      <div style={{ width: p.w, height: p.h, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
        <div style={{ position: 'relative', height: '100%', aspectRatio: '208/562' }}>
          <img src={img} alt="Carro (imagem do utilizador)" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
          {boxes.map((b, i) => <div key={i} style={{ position: 'absolute', ...b, opacity: 0.75, borderRadius: 4, mixBlendMode: 'screen' }} />)}
        </div>
      </div>
    );
  }
  return (
    <div style={{ width: p.w, height: p.h, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <svg viewBox="-4 0 208 562" preserveAspectRatio="xMidYMid meet" style={{ width: '100%', height: '100%' }} role="img" aria-label="Carro de F1 visto de cima, à escala: 5,6 m por 2,0 m">
        <g stroke="#0d0d13" strokeWidth={2.2} strokeLinejoin="round">
          <path d="M46 206 L154 206 L176 234 L180 394 L156 430 L44 430 L20 394 L24 234 Z" fill={v.floor} />
          <path d="M24 246 L14 252 L14 300 L22 304 Z M176 246 L186 252 L186 300 L178 304 Z" fill={v.floor} />
          <path d="M48 432 L152 432 L150 470 L148 506 L52 506 L50 470 Z" fill={v.diff} />
        </g>
        <g stroke="#0d0d13" strokeWidth={1.4}><line x1="68" y1="440" x2="64" y2="504" /><line x1="84" y1="440" x2="83" y2="504" /><line x1="100" y1="440" x2="100" y2="504" /><line x1="116" y1="440" x2="117" y2="504" /><line x1="132" y1="440" x2="136" y2="504" /></g>
        <g stroke="#9a9ab4" strokeWidth={2.4} strokeLinecap="round" fill="none">
          <path d="M31 100 L82 90 M31 100 L84 140" /><path d="M31 117 L82 110 M31 117 L86 166" /><path d="M31 108 L83 126" strokeWidth={1.4} />
          <path d="M169 100 L118 90 M169 100 L116 140" /><path d="M169 117 L118 110 M169 117 L114 166" /><path d="M169 108 L117 126" strokeWidth={1.4} />
          <path d="M41 456 L88 444 M41 456 L88 470" /><path d="M41 474 L90 486 M41 474 L92 498" />
          <path d="M159 456 L112 444 M159 456 L112 470" /><path d="M159 474 L110 486 M159 474 L108 498" />
        </g>
        <g stroke="#0d0d13" strokeWidth={2}>
          <rect x="0" y="72" width="30" height="72" rx="7" fill={v.tfl} />
          <rect x="170" y="72" width="30" height="72" rx="7" fill={v.tfr} />
          <rect x="0" y="429" width="40" height="72" rx="8" fill={v.trl} />
          <rect x="160" y="429" width="40" height="72" rx="8" fill={v.trr} />
        </g>
        <g stroke="#0d0d13" strokeOpacity={0.45} strokeWidth={1.2} fill="none">
          <line x1="4" y1="80" x2="4" y2="136" /><line x1="26" y1="80" x2="26" y2="136" /><line x1="174" y1="80" x2="174" y2="136" /><line x1="196" y1="80" x2="196" y2="136" />
          <line x1="5" y1="437" x2="5" y2="493" /><line x1="35" y1="437" x2="35" y2="493" /><line x1="165" y1="437" x2="165" y2="493" /><line x1="195" y1="437" x2="195" y2="493" />
        </g>
        <g fill="#5a5a72" stroke="#0d0d13" strokeWidth={1.2}><rect x="29" y="96" width="6" height="24" rx="1" /><rect x="165" y="96" width="6" height="24" rx="1" /><rect x="39" y="452" width="6" height="26" rx="1" /><rect x="155" y="452" width="6" height="26" rx="1" /></g>
        <g stroke="#0d0d13" strokeWidth={2} strokeLinejoin="round">
          <path d="M98 6 L16 10 Q9 11 9 17 L9 22 L98 18 Z" fill={v.fwl} />
          <path d="M10 25 L98 21 L98 26 L11 30 Z" fill={v.fwl} />
          <path d="M11 33 L86 28 L88 34 L12 38 Z" fill={v.fwl} />
          <path d="M13 41 L78 36 L80 41 L14 46 Z" fill={v.fwl} />
          <path d="M102 6 L184 10 Q191 11 191 17 L191 22 L102 18 Z" fill={v.fwr} />
          <path d="M190 25 L102 21 L102 26 L189 30 Z" fill={v.fwr} />
          <path d="M189 33 L114 28 L112 34 L188 38 Z" fill={v.fwr} />
          <path d="M187 41 L122 36 L120 41 L186 46 Z" fill={v.fwr} />
          <path d="M1 6 L9 6 L9 52 L3 52 Q1 52 1 50 Z" fill={v.fwl} />
          <path d="M199 6 L191 6 L191 52 L197 52 Q199 52 199 50 Z" fill={v.fwr} />
        </g>
        <g stroke="#0d0d13" strokeWidth={2} strokeLinejoin="round">
          <path d="M80 236 L60 236 Q34 240 30 264 L32 334 Q40 400 74 432 L88 452 L86 300 L84 248 Z" fill={v.spl} />
          <path d="M120 236 L140 236 Q166 240 170 264 L168 334 Q160 400 126 432 L112 452 L114 300 L116 248 Z" fill={v.spr} />
        </g>
        <path d="M58 240 L80 240 M142 240 L120 240" stroke="#0d0d13" strokeWidth={5} strokeLinecap="round" />
        <path d="M36 300 Q44 380 78 424 M164 300 Q156 380 122 424" stroke="#0d0d13" strokeOpacity={0.5} strokeWidth={1.2} fill="none" />
        <g stroke="#0d0d13" strokeWidth={2} strokeLinejoin="round">
          <path d="M82 150 L118 150 L126 210 L128 296 L124 330 L116 420 L108 474 L92 474 L84 420 L76 330 L72 296 L74 210 Z" fill={v.body} />
          <path d="M91 14 Q100 4 109 14 L118 150 L82 150 Z" fill={v.body} />
        </g>
        <path d="M100 18 L100 146 M100 316 L100 470" stroke="#0d0d13" strokeOpacity={0.55} strokeWidth={1.4} />
        <path d="M92 296 Q100 286 108 296 L107 314 L93 314 Z" fill="#0d0d13" />
        <path d="M66 226 L78 229 M134 226 L122 229" stroke="#9a9ab4" strokeWidth={1.8} />
        <g fill="#6a6a84" stroke="#0d0d13" strokeWidth={1.2}><rect x="54" y="221" width="13" height="8" rx="2" /><rect x="133" y="221" width="13" height="8" rx="2" /></g>
        <rect x="83" y="206" width="34" height="82" rx="14" fill="#0d0d13" />
        <circle cx="100" cy="254" r="10" fill={v.helmet} stroke="#0d0d13" strokeWidth={1.5} />
        <path d="M93 251 L107 251" stroke="#0d0d13" strokeWidth={3} strokeLinecap="round" />
        <path d="M100 190 L100 203 M80 286 L80 226 Q80 204 100 202 Q120 204 120 226 L120 286" fill="none" stroke="#c4c4d8" strokeWidth={3.5} strokeLinecap="round" />
        <g stroke="#0d0d13" strokeWidth={2} strokeLinejoin="round">
          <rect x="64" y="500" width="72" height="8" rx="1" fill={v.rw} />
          <rect x="51" y="518" width="98" height="16" rx="2" fill={v.rw} />
          <rect x="53" y="536" width="94" height="10" rx="2" fill={v.rw} />
          <rect x="45" y="510" width="7" height="46" rx="2" fill={v.rw} />
          <rect x="148" y="510" width="7" height="46" rx="2" fill={v.rw} />
        </g>
        <rect x="97" y="506" width="6" height="14" fill="#5a5a72" />
        <rect x="95" y="550" width="10" height="6" rx="1" fill="#e10600" />
      </svg>
    </div>
  );
}
