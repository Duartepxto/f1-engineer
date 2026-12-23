// Personalizar: editor de layout por perfil (grelha 24 × 16).
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type KeyboardEvent } from 'react';
import { useStore } from '../store';
import { CATALOG, CATEGORIES, PROFILE_NAMES, PROFILE_SESSIONS, DEFAULT_LAYOUTS } from '../../shared/layouts';
import type { ProfileLayout, WidgetPlacement, WidgetType } from '../../shared/types';
import type { SessionKind } from '../../shared/f1';
import { C, mono } from '../components/common';
import { COLS, ROWS, Grid } from '../components/Grid';
import { useSize } from '../components/useSize';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const overlaps = (a: WidgetPlacement, b: WidgetPlacement) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function freeSpot(ws: WidgetPlacement[], w: number, h: number) {
  for (let y = 0; y <= ROWS - h; y++) for (let x = 0; x <= COLS - w; x++) {
    const c = { id: '', type: 'laps' as WidgetType, x, y, w, h };
    if (!ws.some((o) => overlaps(o, c))) return { x, y };
  }
  return null;
}

export function CustomizePage({ initial }: { initial: SessionKind }) {
  const settings = useStore((s) => s.settings);
  const save = useStore((s) => s.saveSettings);
  const [preset, setPreset] = useState<SessionKind>(initial);
  const [lay, setLay] = useState<Record<SessionKind, ProfileLayout> | null>(null);
  const [undo, setUndo] = useState<Record<SessionKind, ProfileLayout>[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [library, setLibrary] = useState(false);
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [ref, size] = useSize<HTMLDivElement>();
  const drag = useRef<{ id: string; mode: 'move' | 'size'; sx: number; sy: number; o: WidgetPlacement; pushed: boolean } | null>(null);
  const preview = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (settings && !lay) setLay(clone(settings.layouts)); }, [settings, lay]);
  if (!settings || !lay) return <div className="empty">A carregar…</div>;

  const cur = lay[preset];
  const ws = cur.widgets;
  const selW = ws.find((w) => w.id === sel) ?? null;
  const dirty = JSON.stringify(lay) !== JSON.stringify(settings.layouts);

  const commit = (next: Record<SessionKind, ProfileLayout>, push = true) => { if (push) setUndo((u) => [...u.slice(-30), lay]); setLay(next); };
  const update = (fn: (p: ProfileLayout) => void, push = true) => { const n = clone(lay); fn(n[preset]); commit(n, push); };
  const patchW = (id: string, patch: Partial<WidgetPlacement>, push = true) => update((p) => {
    const w = p.widgets.find((x) => x.id === id)!;
    Object.assign(w, patch);
    w.w = Math.max(2, Math.min(COLS, w.w)); w.h = Math.max(2, Math.min(ROWS, w.h));
    w.x = Math.max(0, Math.min(COLS - w.w, w.x)); w.y = Math.max(0, Math.min(ROWS - w.h, w.y));
  }, push);

  const add = (type: WidgetType) => {
    const n = clone(lay);
    const p = n[preset];
    const large = freeSpot(p.widgets, 6, 4);
    const spot = large ?? freeSpot(p.widgets, 4, 3);
    if (!spot) {
      setNotice('Painel cheio. Seleciona um instrumento para o substituir ou reduz o tamanho de outro.');
      return;
    }
    setNotice('');
    let id: string = type;
    let k = 2;
    while (p.widgets.some((w) => w.id === id)) id = `${type}-${k++}`;
    p.widgets.push({ id, type, ...spot, w: large ? 6 : 4, h: large ? 4 : 3 });
    commit(n); setSel(id); setLibrary(false);
  };
  const remove = (id: string) => { update((p) => { p.widgets = p.widgets.filter((w) => w.id !== id); }); setSel(null); };

  const cw = size.w / COLS, ch = size.h / ROWS;
  const onDown = (e: RPointerEvent, w: WidgetPlacement, mode: 'move' | 'size') => {
    e.preventDefault(); e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    setLibrary(false); setSel(w.id);
    drag.current = { id: w.id, mode, sx: e.clientX, sy: e.clientY, o: { ...w }, pushed: false };
  };
  const onMove = (e: RPointerEvent) => {
    const d = drag.current;
    if (!d || !cw) return;
    const dx = Math.round((e.clientX - d.sx) / cw), dy = Math.round((e.clientY - d.sy) / ch);
    const patch = d.mode === 'move' ? { x: d.o.x + dx, y: d.o.y + dy } : { w: d.o.w + dx, h: d.o.h + dy };
    patchW(d.id, patch, !d.pushed);
    d.pushed = true;
  };
  const onUp = () => { drag.current = null; };
  const onKey = (e: KeyboardEvent, w: WidgetPlacement) => {
    const m: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (e.key === 'Delete') { remove(w.id); return; }
    const v = m[e.key];
    if (!v) return;
    e.preventDefault();
    patchW(w.id, e.shiftKey ? { w: w.w + v[0], h: w.h + v[1] } : { x: w.x + v[0], y: w.y + v[1] });
  };

  const doSave = async () => { await save({ layouts: lay }); setSaved(PROFILE_NAMES[preset]); setTimeout(() => setSaved(null), 2000); };
  const doExport = () => {
    const blob = new Blob([JSON.stringify({ app: 'f1-engineer', layouts: lay }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'f1-engineer-perfis.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const doImport = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      const L = j.layouts ?? j;
      if (!L.corrida?.widgets || !L.quali?.widgets || !L.treinos?.widgets) throw new Error('formato');
      for (const k of ['corrida', 'quali', 'treinos'] as const) L[k].widgets = L[k].widgets.filter((w: WidgetPlacement) => CATALOG[w.type]);
      commit({ ...lay, ...L });
    } catch { alert('Ficheiro de perfis inválido.'); }
  };

  const onPanel = new Set(ws.map((w) => w.type));
  const ql = q.trim().toLowerCase();
  const tileStyle = (w: WidgetPlacement) => {
    const s = w.id === sel;
    const clash = ws.some((o) => o.id !== w.id && overlaps(o, w));
    return { background: s ? '#2a2a3a' : C.panel, border: s ? `2px solid ${C.red}` : clash ? `2px dashed ${C.amber}` : `1px solid ${C.field}` };
  };

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }} className="form editor" data-library={library}>
      <dialog ref={preview} className="layout-preview">
        <div className="wh"><span>{PROFILE_NAMES[preset]} · Pré-visualização</span>
          <button className="btn" onClick={() => preview.current?.close()}>Voltar ao editor</button>
        </div>
        <Grid widgets={ws} hideHeaders={cur.hideHeaders} />
      </dialog>
      <div className="edit-tools" style={{ height: 56, flex: 'none', display: 'flex', alignItems: 'center', gap: 14, padding: '0 16px', borderBottom: `1px solid ${C.line}`, background: C.inner }}>
        <button className="btn" aria-pressed={library} onClick={() => setLibrary(!library)}>{library ? 'Fechar biblioteca' : '+ Instrumento'}</button>
        <div style={{ display: 'flex', border: `1px solid ${C.field}` }} role="tablist">
          {(Object.keys(PROFILE_NAMES) as SessionKind[]).map((k) => {
            const on = k === preset;
            return <button key={k} type="button" role="tab" aria-selected={on} onClick={() => { setPreset(k); setSel(null); }} style={{ height: 36, padding: '0 16px', border: 0, fontSize: 14, fontWeight: 700, background: on ? C.text : 'transparent', color: on ? C.bg : C.text }}>{PROFILE_NAMES[k]}</button>;
          })}
        </div>
        <label className="ck"><input type="checkbox" checked={settings.autoProfile} onChange={(e) => save({ autoProfile: e.target.checked })} />Perfil automático</label>
        <div style={{ flex: 1 }} />
        <button type="button" className="btn" disabled={!undo.length} onClick={() => { setLay(undo[undo.length - 1]); setUndo(undo.slice(0, -1)); }}>Desfazer</button>
        <details className="profile-actions"><summary>Mais opções</summary><div>
        <button type="button" className="btn" onClick={() => { const n = clone(lay); n[preset] = clone(DEFAULT_LAYOUTS[preset]); commit(n); setSel(null); }}>Usar painel de engenharia</button>
        <button type="button" className="btn" onClick={() => fileRef.current?.click()}>Importar</button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ''; }} />
        <button type="button" className="btn" onClick={doExport}>Exportar</button></div></details>
        <button type="button" className="btn" onClick={() => preview.current?.showModal()}>Pré-visualizar</button>
        <button type="button" className="btn primary" onClick={doSave}>{saved ? 'Guardado' : `Guardar${dirty ? ' •' : ''}`}</button>
      </div>

      <div style={{ flex: 1, display: 'flex', gap: 12, padding: 12, minHeight: 0 }}>
        <aside className="w" style={{ width: 340, flex: 'none' }}>
          <div className="wh"><span>Instrumentos</span><span>{ws.length} / {Object.keys(CATALOG).length} NO PAINEL</span></div>
          <div style={{ padding: '10px 12px 4px' }}><input type="search" aria-label="Procurar instrumento" placeholder="Procurar por nome…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 12px 10px', minHeight: 0 }}>
            {notice && <p role="status">{notice}</p>}
            {ql && !Object.values(CATALOG).some((item) => item.name.toLowerCase().includes(ql)) && (
              <div className="empty">Nenhum instrumento encontrado.</div>
            )}
            {CATEGORIES.map(([cat, types]) => {
              const list = types.filter((t) => !ql || CATALOG[t].name.toLowerCase().includes(ql));
              if (!list.length) return null;
              return (
                <div key={cat}>
                  <div style={{ height: 28, display: 'flex', alignItems: 'flex-end', paddingBottom: 3, fontSize: 11, fontWeight: 700, letterSpacing: '.14em', color: C.muted }}>{cat}</div>
                  {list.map((t) => (
                    <div key={t} style={{ height: 36, display: 'flex', alignItems: 'center', gap: 8, borderBottom: `1px solid ${C.line2}` }}>
                      <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{CATALOG[t].name}</span>
                      {onPanel.has(t) && <span style={{ fontSize: 12, fontWeight: 700, color: C.green }}>✓</span>}
                      <button type="button" aria-label={`Adicionar ${CATALOG[t].name}`} onClick={() => add(t)} style={{ height: 28, padding: '0 10px', background: 'transparent', border: `1px solid ${C.field}`, color: C.text, fontSize: 12, fontWeight: 700 }}>+ Adicionar</button>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <section className="w" style={{ flex: '3 1 0', minHeight: 0 }}>
            <div className="wh"><span>PRÉ-VISUALIZAÇÃO · GRELHA 24 × 16</span><span>ARRASTA PELO NOME · REDIMENSIONA PELO CANTO · SETAS MOVEM</span></div>
            <div style={{ flex: 1, padding: 12, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div ref={ref} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onPointerDown={() => setSel(null)}
                style={{ height: '100%', maxWidth: '100%', aspectRatio: '16 / 9', position: 'relative', backgroundColor: C.bg, backgroundImage: 'linear-gradient(#232331 1px,transparent 1px),linear-gradient(90deg,#232331 1px,transparent 1px)', backgroundSize: `calc(100% / ${COLS}) calc(100% / ${ROWS})`, touchAction: 'none' }}>
                {ws.map((w) => {
                  const s = w.id === sel;
                  return (
                    <div key={w.id} style={{ position: 'absolute', padding: 3, left: `${(w.x / COLS) * 100}%`, top: `${(w.y / ROWS) * 100}%`, width: `${(w.w / COLS) * 100}%`, height: `${(w.h / ROWS) * 100}%` }}>
                      <button type="button" onPointerDown={(e) => onDown(e, w, 'move')} onKeyDown={(e) => onKey(e, w)} onFocus={() => setSel(w.id)}
                        aria-label={`${CATALOG[w.type].name}, coluna ${w.x + 1}, linha ${w.y + 1}, ${w.w} por ${w.h} células`}
                        style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2, padding: '8px 10px', cursor: 'move', color: C.text, overflow: 'hidden', ...tileStyle(w) }}>
                        <span style={{ fontSize: 14, fontWeight: 700, textAlign: 'left' }}>{CATALOG[w.type].name}</span>
                        <span style={{ fontSize: 12, color: C.muted, textAlign: 'left' }}>{(w.options?.variante as string) ?? CATALOG[w.type].variants[0]}</span>
                        <span style={{ marginTop: 'auto', ...mono, fontSize: 12, color: C.muted }}>{w.w} × {w.h}</span>
                      </button>
                      {s && <>
                        <i style={{ position: 'absolute', left: 3, top: 3, width: 12, height: 12, background: C.red, pointerEvents: 'none' }} />
                        <i onPointerDown={(e) => onDown(e, w, 'size')} title="Redimensionar" style={{ position: 'absolute', right: 3, bottom: 3, width: 14, height: 14, background: C.red, cursor: 'nwse-resize' }} />
                      </>}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
          <section className="w" style={{ flex: 'none' }}>
            <div className="wh"><span>{PROFILE_NAMES[preset]}</span><span>{PROFILE_SESSIONS[preset].join(' · ')}</span></div>
            <div style={{ padding: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                {([['themeOnFlags', 'O tema muda com as bandeiras'], ['showFlagBar', 'Mostrar a barra de bandeiras'], ['voice', 'Engenheiro fala por voz neste perfil'], ['hideHeaders', 'Ocultar títulos dos instrumentos']] as const).map(([k, l]) => (
                  <label key={k} className="ck"><input type="checkbox" checked={cur[k]} onChange={(e) => update((p) => { p[k] = e.target.checked; })} />{l}</label>
                ))}
              </div>
            </div>
          </section>
        </div>

        <aside className="w" style={{ width: 360, flex: 'none' }}>
          <div className="wh"><span>Propriedades</span></div>
          {!selW ? <div className="empty">Seleciona um instrumento na grelha para o configurar ou abre a biblioteca em + Instrumento.</div> : (
            <div className="scroll" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16, padding: '14px 16px', minHeight: 0 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}><span style={{ fontSize: 22, fontWeight: 900 }}>{CATALOG[selW.type].name}</span><span style={{ fontSize: 13, color: C.muted }}>Dados: {CATALOG[selW.type].source}</span></div>
              <label className="fl">VARIANTE
                <select value={(selW.options?.variante as string) ?? CATALOG[selW.type].variants[0]} onChange={(e) => patchW(selW.id, { options: { ...selW.options, variante: e.target.value } })}>
                  {CATALOG[selW.type].variants.map((v) => <option key={v}>{v}</option>)}
                </select>
              </label>
              <label className="fl">Substituir instrumento
                <select value={selW.type} onChange={e => {
                  patchW(selW.id, { type: e.target.value as WidgetType, options: {} });
                  setNotice('');
                }}>
                  {CATEGORIES.map(([name, types]) => <optgroup key={name} label={name}>
                    {types.map(type => <option key={type} value={type}>{CATALOG[type].name}</option>)}
                  </optgroup>)}
                </select>
              </label>
              <label className="fl">Trocar de lugar com
                <select value="" onChange={e => {
                  const target = ws.find(w => w.id === e.target.value);
                  if (!target) return;
                  update(profile => {
                    const a = profile.widgets.find(w => w.id === selW.id)!;
                    const b = profile.widgets.find(w => w.id === target.id)!;
                    for (const key of ['x','y','w','h'] as const) [a[key], b[key]] = [b[key], a[key]];
                  });
                }}>
                  <option value="">Escolher instrumento…</option>
                  {ws.filter(w => w !== selW).map(w => <option key={w.id} value={w.id}>{CATALOG[w.type].name}</option>)}
                </select>
              </label>
              {selW.type === 'map' && <label className="ck"><input type="checkbox" checked={selW.options?.Rivais !== false}
                onChange={e => patchW(selW.id, { options: { ...selW.options, Rivais: e.target.checked } })} />Mostrar rivais</label>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="fl">POSIÇÃO E TAMANHO (CÉLULAS)</span>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,minmax(0,1fr))', gap: 6 }}>
                  {([['x', 'Coluna', 1], ['y', 'Linha', 1], ['w', 'Largura', 0], ['h', 'Altura', 0]] as const).map(([k, l, off]) => (
                    <label key={k} style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 11, color: C.muted }}>{l}
                      <input type="number" value={selW[k] + off} style={{ ...mono }} onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) patchW(selW.id, { [k]: v - off }); }} />
                    </label>
                  ))}
                </div>
              </div>
              <button type="button" className="btn danger" style={{ marginTop: 'auto', height: 40 }} onClick={() => remove(selW.id)}>Remover do painel</button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
