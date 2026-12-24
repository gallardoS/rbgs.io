import { useEffect, useState } from 'react';
import { useLocale } from './locales';

type Online = { battleTag: string; region: string; companion: 'CONNECTED' | 'OFFLINE' | 'UNLINKED' };
type Waiting = { battleTag: string; character: string; realm: string; region: string; queue: 'SOLO' | 'PREMADE';
  role: string; characterClass: string; enteredAt: string; groupNumber: number | null };
type Activity = { at: string; online: Online[]; waiting: Waiting[] };
type Sample = { at: number; count: number };
const time = (at: number) => new Date(at).toLocaleTimeString([], { hour12: false });
const statuses = { CONNECTED: 'terminalConnected', OFFLINE: 'terminalOffline', UNLINKED: 'terminalUnlinked' } as const;

function Chart({ samples }: { samples: Sample[] }) {
  const { t } = useLocale();
  const first = samples[0], last = samples[samples.length - 1];
  const peak = Math.max(...samples.map(s => s.count));
  const x = (s: Sample) => 4 + 392 * (s.at - first.at) / Math.max(60000, last.at - first.at);
  const y = (s: Sample) => 73 - 65 * s.count / Math.max(1, peak);
  const line = samples.map((s, i) => (i && s.at - samples[i-1].at < 22000 ? 'L' : 'M') + x(s) + ' ' + y(s)).join(' ');
  return <div className="activity-chart">
    <div><b>{last.count}</b> {t('terminalOnline')} <span>MAX {peak}</span></div>
    <svg viewBox="0 0 400 80" preserveAspectRatio="none" role="img" aria-label={t('terminalOnline') + ' · ' + last.count}>
      <path d={line} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {samples.map(s => <circle key={s.at} cx={x(s)} cy={y(s)} r={s === last ? 3.5 : 1.8} fill="currentColor">
        <title>{time(s.at)} · {s.count}</title>
      </circle>)}
    </svg>
    <div>{time(first.at)}<span>{time(last.at)}</span></div>
  </div>;
}

function elapsed(at: string, start: string) {
  const seconds = Math.max(0, Math.floor((Date.parse(at) - Date.parse(start)) / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function ModeratorActivity({ onDenied }: { onDenied: () => void }) {
  const { t } = useLocale();
  const [data, setData] = useState<Activity | null>(null);
  const [samples, setSamples] = useState<Sample[]>([]);
  const [failed, setFailed] = useState(false);
  const [queue, setQueue] = useState('ALL');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let running = false;
    async function update() {
      if (running || document.hidden) return;
      running = true;
      try {
        const response = await fetch('/api/v1/moderation/activity', {
          cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])
        });
        if (signal.aborted) return;
        if (response.status === 401 || response.status === 403) return onDenied();
        if (!response.ok) throw Error();
        const value: Activity = await response.json();
        if (signal.aborted) return;
        const at = Date.parse(value.at);
        if (!Number.isFinite(at) || !Array.isArray(value.online) || !Array.isArray(value.waiting)) throw Error();
        setSamples(old => [...old.filter(s => s.at > at - 900000 && s.at < at), { at, count: value.online.length }]);
        setData(value); setFailed(false);
      } catch {
        if (!signal.aborted) { setFailed(true); setData(null); }
      } finally { running = false; }
    }
    void update();
    const timer = window.setInterval(update, 10000);
    document.addEventListener('visibilitychange', update);
    return () => { controller.abort(); clearInterval(timer); document.removeEventListener('visibilitychange', update); };
  }, [onDenied]);

  const rows = data?.waiting.filter(p => queue === 'ALL' || p.queue === queue);
  const status = failed ? <p role="alert">{t('terminalUnavailable')}</p> : <p role="status">…</p>;
  return <>
    <section data-panel="online" className="mod-online">
      <header className="moderation-toolbar"><h2>{t('terminalOnline')}</h2><small>WEB ≤ 30s · 10s ↻</small></header>
      {data ? <>
        <Chart samples={samples} />
        <table><thead><tr><th>BattleTag</th><th>{t('terminalRegion')}</th><th>Companion</th></tr></thead>
          <tbody>{data.online.map((p,i) => <tr key={i}><td>{p.battleTag}</td><td>{p.region}</td>
            <td className={'presence-' + p.companion}>{t(statuses[p.companion])}</td></tr>)}</tbody>
        </table>
      </> : status}
    </section>
    <section data-panel="queue" className="mod-queue">
      <header className="moderation-toolbar"><h2>{t('terminalQueue')} · {rows?.length ?? '—'}</h2>
        <select aria-label={t('terminalQueue')} value={queue} onChange={e => setQueue(e.target.value)}>
          <option value="ALL">{t('moderationAll')}</option>
          <option value="SOLO">SoloQ</option><option value="PREMADE">Premade</option>
        </select>
      </header>
      {data && rows ? <>
        <div className="queue-totals">{['SOLO','PREMADE'].map(kind => <span key={kind}>
          {kind === 'SOLO' ? 'SoloQ' : 'Premade'} <b>{data.waiting.filter(p => p.queue === kind).length}</b>
        </span>)}<time>{time(Date.parse(data.at))}</time></div>
        {rows.length === 0 ? <p>{t('terminalNoQueue')}</p> : <table>
          <thead><tr><th>BattleTag</th><th>{t('terminalQueue')}</th><th>{t('terminalRoles')}</th><th>{t('terminalWait')}</th></tr></thead>
          <tbody>{rows.map((p,i) => <tr key={i}>
            <td>{p.battleTag}<small>{p.character} · {p.realm} · {p.region}</small></td>
            <td>{p.queue === 'SOLO' ? 'SoloQ' : 'Premade #' + p.groupNumber}</td>
            <td>{p.role}<small>{p.characterClass}</small></td>
            <td>{elapsed(data.at, p.enteredAt)}</td>
          </tr>)}</tbody>
        </table>}
      </> : status}
    </section>
  </>;
}
