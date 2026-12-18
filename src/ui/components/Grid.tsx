// Painel: grelha 24 × 16 que ocupa o espaço disponível. Cada widget recebe a largura e
// a altura reais em píxeis, como no design.
import { useEffect, useRef, useState } from 'react';
import type { WidgetPlacement } from '../../shared/types';
import { WIDGETS } from '../widgets';

export const COLS = 24, ROWS = 16, GAP = 12;

export function useSize<T extends HTMLElement>(mounted = true) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);
  return [ref, size] as const;
}

export function cellRect(p: { x: number; y: number; w: number; h: number }, W: number, H: number, gap = GAP) {
  const cw = (W + gap) / COLS, ch = (H + gap) / ROWS;
  return { left: Math.round(p.x * cw), top: Math.round(p.y * ch), width: Math.round(p.w * cw - gap), height: Math.round(p.h * ch - gap) };
}

export function Grid({ widgets, hideHeaders }: { widgets: WidgetPlacement[]; hideHeaders: boolean }) {
  const [ref, size] = useSize<HTMLDivElement>();
  return (
    <div ref={ref} style={{ position: 'relative', flex: 1, minHeight: 0, margin: GAP }}>
      {size.w > 0 && widgets.map((p) => {
        const Cmp = WIDGETS[p.type];
        if (!Cmp) return null;
        const r = cellRect(p, size.w, size.h);
        return (
          <div key={p.id} style={{ position: 'absolute', ...r }}>
            <Cmp w={r.width} h={r.height} options={p.options} hideHeader={hideHeaders} />
          </div>
        );
      })}
    </div>
  );
}
