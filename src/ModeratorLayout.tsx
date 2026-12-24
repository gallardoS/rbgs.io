import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { useLocale } from './locales';
import type { MessageKey } from './locales/en';

type Split = 'row' | 'top' | 'bottom' | 'last';
type Layout = Record<Split, number> & { order: string[] };
type Drag = { pointer: number; initial: Layout; split?: Split; panel?: string; target?: string };
const path = '/api/v1/moderation/layout';
const defaults = (admin: boolean): Layout => admin
  ? { order: ['feed','online','tests','users','queue'], row: 46, top: 65, bottom: 32, last: 65 }
  : { order: ['feed','online','tests','queue'], row: 46, top: 60, bottom: 60, last: 100 };

function limits(layout: Layout, split: Split) {
  switch (split) {
    case 'row': return [25,75];
    case 'top': return [20,80];
    case 'bottom': return [20,layout.last - 20];
    case 'last': return [layout.bottom + 20,80];
  }
}

function gridStyle({ order, row, top, bottom, last }: Layout) {
  const edges = [0, top, 100, bottom, last, 100];
  const style: Record<string,string> = { gridTemplateRows: row + '% ' + (100-row) + '%' };
  order.forEach((name, i) => {
    const start = i === 2 ? 0 : edges[i];
    style['--' + name] = (i < 2 ? 1 : 2) + ' / ' + (start + 1) + ' / auto / ' + (edges[i+1] + 1);
    style['--' + name + '-order'] = String(i);
  });
  return style as CSSProperties;
}

export function ModeratorLayout({ role, children }: { role: string; children: ReactNode }) {
  const { t } = useLocale();
  const admin = role === 'ADMIN';
  const [layout, setLayout] = useState(() => defaults(admin));
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const pending = useRef(Promise.resolve());
  const revision = useRef(0);

  useEffect(() => {
    const controller = new AbortController();
    setNotice(null);
    void (async () => {
      try {
        const response = await fetch(path, { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) });
        if (!response.ok) throw Error();
        const value: Layout = response.status === 204 ? defaults(admin) : await response.json();
        if (controller.signal.aborted) return;
        setLayout(value); setReady(true);
      } catch { if (!controller.signal.aborted) setNotice('layoutError'); }
    })();
    return () => controller.abort();
  }, [admin, attempt]);

  function save(next: Layout) {
    const version = ++revision.current;
    setLayout(next); setNotice('selectionSaving');
    const token = document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.slice(11);
    pending.current = pending.current.then(async () => {
      if (version !== revision.current) return;
      try {
        if (!token) throw Error();
        const result = await fetch(path, {
          method: 'PUT', keepalive: true, signal: AbortSignal.timeout(8000),
          headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token) },
          body: JSON.stringify(next)
        });
        if (result.status !== 204) throw Error();
        if (version === revision.current) setNotice('layoutSaved');
      } catch { if (version === revision.current) setNotice('layoutError'); }
    });
  }

  function start(e: PointerEvent<HTMLDivElement>) {
    if (!ready || drag || e.button !== 0 || !e.isPrimary || !window.matchMedia('(min-width: 801px)').matches) return;
    const target = e.target as HTMLElement;
    const split = target.dataset.split as Split | undefined;
    const panel = target.closest('h2')?.closest<HTMLElement>('[data-panel]')?.dataset.panel;
    if (!split && !panel) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ pointer: e.pointerId, initial: layout, split, panel });
  }

  function update(e: PointerEvent<HTMLDivElement>, end: boolean) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { split, panel, initial } = drag;
    const grid = e.currentTarget;
    if (split) {
      const rect = grid.getBoundingClientRect();
      const ratio = split === 'row' ? (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width;
      const [min,max] = limits(initial, split);
      const value = Math.max(min, Math.min(max, Math.round(ratio * 100)));
      const next = { ...initial, [split]: value };
      if (end && value !== initial[split]) save(next);
      else setLayout(next);
    } else if (panel) {
      const section = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-panel]');
      const target = section && grid.contains(section) ? section.dataset.panel : undefined;
      if (end && target && target !== panel) {
        save({ ...initial, order: initial.order.map(id => id === panel ? target : id === target ? panel : id) });
      } else if (target !== drag.target) setDrag({ ...drag, target });
    }
    if (end) setDrag(null);
  }

  function cancel() {
    if (drag) { setLayout(drag.initial); setDrag(null); }
  }

  function separator(split: Split) {
    const [min,max] = limits(layout, split);
    const horizontal = split === 'row';
    const style = horizontal ? { top: layout.row + '%' } : {
      left: layout[split] + '%', top: split === 'top' ? 0 : layout.row + '%',
      height: (split === 'top' ? layout.row : 100 - layout.row) + '%'
    };
    return <div role="separator" aria-label={t('layoutResize')} tabIndex={ready ? 0 : -1}
      aria-orientation={horizontal ? 'horizontal' : 'vertical'} aria-valuemin={min} aria-valuemax={max}
      aria-valuenow={layout[split]} data-split={split} style={style} title={t('layoutResize')}
      onKeyDown={e => {
        if (!ready || drag) return;
        const delta = e.key === (horizontal ? 'ArrowDown' : 'ArrowRight') ? 1 :
          e.key === (horizontal ? 'ArrowUp' : 'ArrowLeft') ? -1 : 0;
        if (!delta) return;
        e.preventDefault();
        save({ ...layout, [split]: Math.max(min, Math.min(max, layout[split] + delta)) });
      }} />;
  }

  return <main className="mod-terminal">
    <div className="mod-bar">
      <h1>{t('navigationModerator')}</h1>
      <span className="layout-hint">{t('layoutHint')}</span>
      <span role="status">{notice && t(notice)}</span>
      {notice === 'layoutError' && <button onClick={() => ready ? save(layout) : setAttempt(n => n+1)}>{t('moderationRetry')}</button>}
      <button disabled={!ready || !!drag} onClick={() => save(defaults(admin))}>{t('layoutReset')}</button>
      <strong>{role}</strong>
    </div>
    <div className="mod-grid" style={gridStyle(layout)} data-moving={drag?.panel} data-target={drag?.target}
      onPointerDown={start} onPointerMove={e => update(e, false)} onPointerUp={e => update(e, true)}
      onLostPointerCapture={cancel} onPointerCancel={cancel}>
      {children}
      {separator('top')}{separator('bottom')}{admin && separator('last')}{separator('row')}
    </div>
  </main>;
}
