// Carro de F1 visto de cima, à escala (5,6 m × 2,0 m), com cores por peça.
export interface CarTopProps {
  w: number; h: number; img?: string;
  body?: string; engine?: string; fwl?: string; fwr?: string; rw?: string; floor?: string; diff?: string;
  spl?: string; spr?: string; tfl?: string; tfr?: string; trl?: string; trr?: string;
}

const G = '#3a3a4b';

export function CarTop(p: CarTopProps) {
  const v = {
    body: p.body ?? 'var(--accent)', fwl: p.fwl ?? G, fwr: p.fwr ?? G, rw: p.rw ?? G, floor: p.floor ?? '#1b1b25',
    diff: p.diff ?? '#262633', spl: p.spl ?? 'var(--accent)', spr: p.spr ?? 'var(--accent)', tfl: p.tfl ?? '#2a2a36', tfr: p.tfr ?? '#2a2a36',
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
        <defs><linearGradient id="car-shade"><stop offset="0" stopColor="#000" stopOpacity=".55" /><stop offset=".5" stopColor="#fff" stopOpacity=".22" /><stop offset="1" stopColor="#000" stopOpacity=".55" /></linearGradient></defs>
        <g stroke="#050508" strokeWidth="2.4" strokeLinejoin="round">
          <path fill={v.diff} d="M56 423H144L151 498H49Z" />
          <path fill={v.rw} d="M39 511H66V497H134V511H161V556H150V541H50V556H39Z" />
          <path fill={v.floor} d="M45 197L100 185L155 197Q188 306 162 382L149 409H140L128 467H72L60 409H51L38 382Q12 306 45 197Z" />
          {[false,true].map(right => (
            <g key={String(right)} transform={right ? 'translate(200 0) scale(-1 1)' : undefined}>
              <path fill={right ? v.fwr : v.fwl} d="M100 6H84L70 17L4 34V87L57 69H100Z" />
              <path fill="none" d="M6 48L85 26M6 68L83 47" /><path fill="none" stroke="#6d6d80" strokeWidth="4" d="M33 105L84 88M33 123L82 140M42 449L83 425M42 470L83 480" />
              <path fill={right ? v.spr : v.spl} d="M47 217L79 203L85 355L73 419L50 371Q27 293 47 217Z" />
              <path fill="#000" fillOpacity=".32" stroke="none" d="M47 217L60 211Q42 293 62 385L50 371Q27 293 47 217Z" />
              <path fill="none" d="M50 239L73 227M47 251L73 240M63 380L84 410V460" />
              {[false,true].map(rear => {
                const color = rear ? (right ? v.trr : v.trl) : (right ? v.tfr : v.tfl);
                const width = rear ? 39 : 33;
                return (
                  <g key={String(rear)} transform={rear ? 'translate(3 420)' : 'translate(3 75)'} stroke={color} fill={color} strokeOpacity="1">
                    <rect width={width} height="76" rx="8" fill="#0c0c12" strokeWidth="5" /><rect x="8" y="6" width={width - 16} height="64" rx="4" stroke="none" fillOpacity=".45" />
                    <rect x={width + 6} y="14" width="7" height="48" rx="3" fillOpacity=".65" />
                  </g>
                );
              })}
            </g>
          ))}
          <path fill={v.body} d="M90 14Q100 4 110 14L116 89L133 164L127 227L117 281V373L109 467H91L83 373V281L73 227L67 164L84 89Z" />
          <path fill="url(#car-shade)" d="M90 14Q100 4 110 14L116 89L133 164L127 227L117 281V373L109 467H91L83 373V281L73 227L67 164L84 89Z" />
          <path fill="#08080c" d="M100 153Q125 153 121 198L115 222H85L79 198Q75 153 100 153Z" />
          <path fill="none" stroke="#c9ccd8" strokeWidth="5" d="M100 146V166M79 192Q100 148 121 192" /><circle cx="100" cy="194" r="10" fill="#ffe600" /><path fill="#08080c" d="M94 236H106L103 290H97Z" />
        </g>
        {p.engine && (
          <g>
            <rect x="36" y="255" width="128" height="51" rx="6" fill="#12141d" fillOpacity=".94" />
            <text x="100" y="293" textAnchor="middle" fill="white" fontSize="39" fontWeight="700">{p.engine}</text>
            <path d="M86 318H114L120 332H132V361L116 371L111 383H89L84 371L68 361V332H80Z" stroke="#cad3df" strokeWidth="3" fill="#697585" />
          </g>
        )}
      </svg>
    </div>
  );
}
