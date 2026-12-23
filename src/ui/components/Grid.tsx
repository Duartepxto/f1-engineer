// Painel: grelha 24 × 16 que ocupa o espaço disponível. Cada widget recebe a largura e
// a altura reais em píxeis, como no design.
import type { WidgetPlacement } from '../../shared/types';
import { WIDGETS } from '../widgets';
import { useSize } from './useSize';

export const COLS = 24, ROWS = 16, GAP = 8;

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
          <div key={p.id} className="slot" style={{ position: 'absolute', ...r, animationDelay: `${(p.x + p.y) * 14}ms` }}>
            <Cmp w={r.width} h={r.height} options={p.options} hideHeader={hideHeaders} />
          </div>
        );
      })}
    </div>
  );
}
