import { useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useLocale } from './locales';
import { localizedPath } from './locale-routing';
import { playerProfilePath } from './player-profile-path';
import { playableClassFromToken } from './PlayerCard';
import { Link } from './LocalizedLink';
import './PlayerLookup.css';

type Suggestion = { name: string; region: 'EU' | 'NA'; level: number; characterClass: string };
type Results = { characters: Suggestion[]; unavailableRegions: string[] };

export function PlayerLookup({ compact = false, onFocus }: { compact?: boolean; onFocus?: () => void }) {
  const { t, language } = useLocale();
  const navigate = useNavigate();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const [active, setActive] = useState(-1);
  const [result, setResult] = useState<{ query: string; data?: Results }>();
  const query = text.trim().toLowerCase().replace(/\s*-\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const visible = open && query.length >= 2 && /^[\p{L}\p{M}']+( [\p{L}\p{M}']+)?$/u.test(query);
  const loaded = result?.query === query;
  const data = loaded ? result.data : undefined;
  const rows = data?.characters ?? [];
  const label = t('leaderboardSearchName');

  const buttonLabel = compact && open ? t('charactersClose') : label;

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/v1/characters/search?' + new URLSearchParams({ q: query }), {
          signal: controller.signal,
        });
        if (!response.ok) throw Error();
        const body: Results = await response.json();
        if (!Array.isArray(body.characters) || !Array.isArray(body.unavailableRegions)) throw Error();
        if (!controller.signal.aborted) setResult({ query, data: { ...body, characters: body.characters.filter(row => row.level === 60) } });
      } catch {
        if (!controller.signal.aborted) setResult({ query });
      }
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [visible, query]);

  useEffect(() => {
    if (visible && active >= 0) document.getElementById(listId + '-' + active)?.scrollIntoView({ block: 'nearest' });
  }, [active, visible, listId]);

  function close() { setOpen(false); setActive(-1); }
  function finish() { close(); setText(''); }

  return <form className={compact && !open ? 'nav-player-search is-compact' : 'nav-player-search'} role="search" aria-label={label} onFocus={onFocus}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) close(); }}
    onSubmit={event => {
      event.preventDefault();
      input.current?.focus();
      setOpen(true);
      const choice = rows[active] ?? (rows.length === 1 ? rows[0] : undefined);
      if (!visible || !choice) return;
      const path = playerProfilePath(choice.region, choice.name);
      if (path) { navigate(localizedPath(path, language)); finish(); }
    }}>
    <input hidden={compact && !open} ref={input} type="search" role="combobox" autoComplete="off" spellCheck={false} maxLength={100}
      aria-expanded={visible} aria-controls={visible ? listId : undefined} aria-autocomplete="list"
      aria-activedescendant={visible && rows[active] ? listId + '-' + active : undefined}
      aria-label={label} placeholder={label} value={text} onFocus={() => setOpen(true)}
      onChange={event => { setText(event.target.value); setActive(-1); setOpen(true); }}
      onKeyDown={event => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Escape') { event.preventDefault(); close(); if (compact) toggle.current?.focus(); }
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        event.preventDefault();
        setOpen(true);
        if (!rows.length) return;
        setActive(event.key === 'ArrowDown' ? (active + 1) % rows.length : active <= 0 ? rows.length - 1 : active - 1);
      }} />
    <button ref={toggle} type={compact ? 'button' : 'submit'} aria-label={buttonLabel} title={buttonLabel}
      aria-expanded={compact ? open : undefined}
      onMouseDown={event => { if (compact) event.preventDefault(); }}
      onClick={compact ? () => {
        if (open) { finish(); toggle.current?.focus(); return; }
        // Reveal and focus in the same tap so mobile browsers open the keyboard.
        flushSync(() => setOpen(true));
        input.current?.focus();
      } : undefined}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        {compact && open ? <path d="M6 6l12 12M6 18 18 6" />
          : <><circle cx="10.5" cy="10.5" r="7" /><path d="m16 16 5 5" /></>}
      </svg>
    </button>
    {visible && <div className="player-suggestions">
      <div id={listId} role="listbox" aria-label={label} aria-busy={!loaded}>
        {rows.map((row, index) => {
          const path = playerProfilePath(row.region, row.name);
          const icon = playableClassFromToken(row.characterClass)?.name.toLowerCase();
          return path && <Link key={path} to={path} role="option" tabIndex={-1}
            id={listId + '-' + index} aria-selected={index === active}
            onMouseDown={event => event.preventDefault()} onClick={finish}>
            {icon ? <img src={'/media/character/class_' + icon + '.jpg'} width="26" height="26" alt="" /> : <span />}
            <span className="player-suggestion-name">{row.name}<small>{row.characterClass} · {t('charactersLevel')} {row.level}</small></span>
            <span className="player-suggestion-region" data-region={row.region}>{row.region}</span>
          </Link>;
        })}
      </div>
      {(!rows.length || !!data?.unavailableRegions.length) && <div role="status">
        {!loaded ? t('playerSearching') : !data ? t('playerSearchError')
          : data.unavailableRegions.length ? t('playerSearchError') + ' · ' + data.unavailableRegions.join(', ')
          : t('leaderboardEmpty')}
      </div>}
    </div>}
  </form>;
}
