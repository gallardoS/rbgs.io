import { useEffect, useState } from 'react';
import { useLocale } from './locales';

type Row = { id: string; displayName: string; region: string; role: string };
type Directory = { items: Row[]; hasMore: boolean };
const path = '/api/v1/moderation/accounts';
const editable = ['USER', 'TESTER', 'MODERATOR'];

export function ModeratorAccounts({ onDenied }: { onDenied: () => void }) {
  const { t } = useLocale();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<Directory | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<{ row: Row; role: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const query = new URLSearchParams({ search, page: String(page) });
        const response = await fetch(path + '?' + query, {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])
        });
        if (response.status === 401 || response.status === 403) return onDenied();
        if (!response.ok) throw Error();
        const result: Directory = await response.json();
        if (!Array.isArray(result.items)) throw Error();
        if (!controller.signal.aborted) setData(result);
      } catch { if (!controller.signal.aborted) setFailed(true); }
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [search, page, refresh, onDenied]);

  function reload(nextPage: number) {
    setPending(null); setNotice(''); setFailed(false); setData(null);
    setPage(nextPage); setRefresh(v => v + 1);
  }

  async function save() {
    if (!pending || busy) return;
    const { row, role } = pending;
    setBusy(true);
    try {
      const token = document.cookie.split('; ').find(c => c.startsWith('XSRF-TOKEN='))?.slice(11);
      if (!token) throw Error();
      const response = await fetch(path + '/' + encodeURIComponent(row.id) + '/role', {
        method: 'PUT', signal: AbortSignal.timeout(10000),
        headers: { 'Content-Type': 'application/json', 'X-XSRF-TOKEN': decodeURIComponent(token) },
        body: JSON.stringify({ expectedRole: row.role, role })
      });
      if (response.status === 401 || response.status === 403) return onDenied();
      if (response.status !== 204) throw Error();
      setData(d => d && ({ ...d, items: d.items.map(item => item.id === row.id ? { ...item, role } : item) }));
      setNotice(t('terminalSaved') + ' · ' + row.displayName + ' → ' + role);
    } catch {
      reload(page);
      setNotice(t('terminalError'));
    } finally { setBusy(false); setPending(null); }
  }

  return <section data-panel="users" className="mod-directory moderator-matches">
    <header className="moderation-toolbar">
      <h2>{t('terminalAccounts')} / {t('terminalRoles')}</h2>
      <button disabled={busy} onClick={() => reload(page)}>{t('moderationRefresh')}</button>
    <input type="search" aria-label="BattleTag" placeholder="BattleTag" maxLength={100} disabled={busy}
      value={search} onChange={e => { setSearch(e.target.value); reload(0); }} />
    </header>
    <p className="mod-info">{t('terminalHelp')}</p>
    {notice && <p role="status">{notice}</p>}
    {failed ? <p role="alert">{t('terminalError')}</p> : !data ? <p role="status">{t('terminalAccounts')}…</p> :
      !data.items.length ? <p>{t('terminalEmpty')}</p> : data.items.map(row =>
        <div className="mod-account" key={row.id}>
          <div><strong>{row.displayName}</strong> <small>{row.region}</small></div>
          <code>{row.role}</code>
          {editable.includes(row.role) && <select aria-label={t('terminalRoles') + ' · ' + row.displayName}
            disabled={busy} value={pending?.row.id === row.id ? pending.role : row.role}
            onChange={e => { setNotice(''); setPending(e.target.value === row.role ? null : { row, role: e.target.value }); }}>
            {editable.map(role => <option key={role}>{role}</option>)}
          </select>}
          {pending?.row.id === row.id && <div className="mod-change">
            <span>{row.displayName} · {row.role} → {pending.role}</span>
            <button disabled={busy} onClick={() => void save()}>{t('terminalApply')}</button>
            <button disabled={busy} onClick={() => setPending(null)}>{t('selectionCancel')}</button>
          </div>}
        </div>)}
    {(page > 0 || data?.hasMore) && <footer className="moderation-actions">
      <button disabled={busy || !page} onClick={() => reload(page - 1)}>{t('leaderboardPrevious')}</button>
      {page + 1}
      <button disabled={busy || !data?.hasMore} onClick={() => reload(page + 1)}>{t('leaderboardNext')}</button>
    </footer>}
  </section>;
}
