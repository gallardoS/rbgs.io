import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Link, NavLink } from './LocalizedLink';
import { PlayerLookup } from './PlayerLookup';
import { basePath, languages, languageLocales, localizedPath } from './locale-routing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from './locales';
import type { MessageKey } from './locales/en';
import { HeroBackground } from './HeroBackground';
import GradualBlur from './GradualBlur';
import { HeroCopy } from './HeroCopy';
import { Leaderboard } from './Leaderboard';
import { standingsEnabled } from './leaderboard-config';
import { LeaderboardProfile } from './LeaderboardProfile';
import { playerProfilePath } from './player-profile-path';
import { MatchJourney } from './MatchJourney';
import { BrandText } from './BrandText';
import { BackToTop } from './BackToTop';
import { LanguageMenu } from './LanguageMenu';
import { SeasonSelection } from './SeasonSelection';
import { AuthenticatedLobby } from './LobbySession';
import { AuthenticatedPremadeQueue, AuthenticatedSoloQueue } from './SoloQueueSession';
import { Settings } from './Settings';
import { PrivacyProvider } from './Privacy';
import { AccountMenu } from './AccountMenu';
import { AvatarPreferenceProvider } from './avatar-preference';
import { ModeratorMatches } from './ModeratorMatches';
import { TesterPopup } from './TesterPopup';
import { MatchHistory } from './MatchHistory';
import { companionSettingsPath, pendingCompanionLink } from './companion-link';
import { BattleNetLoginButton, battleNetLoginPath } from './BattleNetLoginButton';
import { SeasonNotificationsProvider, useSeasonNotice } from './SeasonNotifications';
import pageTitles from './page-titles.json';
import pageDescriptions from './page-descriptions.json';
import internalRoutes from './internal-routes.json';
import { SoloQueueLabPage } from './SoloQueueLab';
import { PremadeQueueLabPage } from './PremadeQueueLab';
import { FloatingNotificationsProvider } from './FloatingNotifications';
import { PlayActivityNotice } from './PlayActivityNotice';

const showWargamesNotice = import.meta.env.VITE_WARGAMES_NOTICE !== 'false';

function dismissWargamesNotice() {
  document.documentElement.dataset.wargamesDismissed = 'true';
  try {
    localStorage.setItem('rbgs:wargames-notice', 'dismissed');
  } catch { /* Keep it hidden for this visit even if storage is disabled. */ }
}

function useSession() {
  const navigate = useNavigate();
  const { language } = useLocale();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('auth')) setAuthError(true);
    const controller = new AbortController();
    fetch('/api/v1/auth/me', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (response.ok && response.status !== 204) setProfile(await response.json() as Profile);
        else if (response.status !== 204) setAuthError(true);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) setAuthError(true);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  async function logout() {
    const token = document.cookie.split('; ').find((cookie) => cookie.startsWith('XSRF-TOKEN='))?.split('=')[1];
    try {
      const response = await fetch('/api/v1/auth/logout', {
        method: 'POST', credentials: 'same-origin', headers: token ? { 'X-XSRF-TOKEN': decodeURIComponent(token) } : {},
      });
      if (response.ok) {
        if (basePath(window.location.pathname) === '/play') navigate(localizedPath('/', language), { replace: true });
        setProfile(null);
      } else setAuthError(true);
    } catch {
      setAuthError(true);
    }
  }

  return { profile, loading, authError, logout };
}

type Session = ReturnType<typeof useSession>;

function PlayPage({ profile, loading, authError }: Session) {
  const { t } = useLocale();
  const redirecting = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const redirectToLogin = useCallback(() => {
    if (redirecting.current) return;
    redirecting.current = true;
    setLeaving(true);
    window.location.replace(battleNetLoginPath);
  }, []);

  useEffect(() => {
    if (!loading && !profile && !authError) redirectToLogin();
  }, [loading, profile, authError, redirectToLogin]);

  return <main className="content play-page">
    <header className="play-heading"><h1>{t('navigationPlay')}</h1></header>
    <div className="play-lobby">{profile && !leaving
      ? <SeasonSelection key={profile.id} accountId={profile.id} onUnauthorized={redirectToLogin} />
      : <div className="play-character-stage">
          {!loading && authError
            ? <><p role="alert">{t('authError')}</p><BattleNetLoginButton /></>
            : <p role="status">{t('authChecking')}</p>}
        </div>}
    </div>
  </main>;
}

function Home({ profile, loading, authError }: Session) {
  const openSeasonNotice = useSeasonNotice();
  const { t } = useLocale();
  const heroRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const hero = heroRef.current;
    if (!hero) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const scroller = document.getElementById('page-scroll');
    let frame = 0;
    let lastOpacity = '';
    const update = () => {
      frame = 0;
      let opacity = '1';
      if (!motion.matches) {
        const bounds = hero.getBoundingClientRect();
        const viewportTop = scroller?.getBoundingClientRect().top ?? 0;
        const progress = Math.max(0, Math.min(1, (viewportTop - bounds.top) / (bounds.height * .85)));
        opacity = String(1 - progress);
      }
      if (opacity !== lastOpacity) {
        hero.style.setProperty('--hero-opacity', opacity);
        lastOpacity = opacity;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    scroller?.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    motion.addEventListener('change', schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      scroller?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      motion.removeEventListener('change', schedule);
    };
  }, []);
  return <main className="home-page"><section className="hero" ref={heroRef} aria-labelledby="hero-heading"><HeroBackground /><div className="hero-content">
    <img className="forever-icon" src="/wow-forever.svg" width="80" height="69" alt="" />
    <HeroCopy as="h1" id="hero-heading" message="heroTitle" />
    <HeroCopy as="p" className="hero-introduction" message="heroSolution" />
    <HeroCopy as="p" className="hero-features" message="heroDescription" />
    <div className="hero-actions">
      {loading ? <p role="status">{t('authChecking')}</p> : profile
        ? <Link className="button hero-play" to="/play" onClick={event => { if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) openSeasonNotice(); }}>{t('navigationPlay')}</Link>
        : <>
          <BattleNetLoginButton />
          <p className="hero-login-note">{t('loginPurpose')} <span>{t('loginPrivacy')}</span></p>
        </>}
      {authError && <p role="alert">{t('authError')}</p>}
    </div>
  </div></section><MatchJourney /><Leaderboard preview />
    <GradualBlur target="page" position="bottom" container="#page-scroll" height="clamp(4rem, 10vh, 7rem)" strength={2} layers={8} zIndex={10} tint="#070808" autoHide />
  </main>;
}

type Profile = { id: string; displayName: string; region: string; role: string };

function Status() {
  const { t } = useLocale();
  const [message, setMessage] = useState<MessageKey>('statusChecking');
  useEffect(() => {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => {
      setMessage('statusUnavailable');
      controller.abort();
    }, 10000);
    fetch('/api/v1/readiness', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        const result: unknown = response.ok ? await response.json() : null;
        if (!controller.signal.aborted) {
          const ready = response.ok && typeof result === 'object' && result !== null
            && 'status' in result && result.status === 'ready';
          setMessage(ready ? 'statusAvailable' : 'statusUnavailable');
        }
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          setMessage('statusUnavailable');
        }
      })
      .finally(() => window.clearTimeout(timeout));
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, []);
  return <main className="content"><h1>{t('statusHeading')}</h1><p role="status">{t(message)}</p></main>;
}

function NotFound() {
  const { t } = useLocale();
  return <main className="content"><h1>{t('notFoundHeading')}</h1><Link to="/">{t('notFoundAction')}</Link></main>;
}

export function App() {
  return <PrivacyProvider><AppRoutes /></PrivacyProvider>;
}

function AppRoutes() {
  const location = useLocation();
  if (import.meta.env.DEV && basePath(location.pathname) === '/premade-lab') return <FloatingNotificationsProvider><PremadeQueueLabPage /></FloatingNotificationsProvider>;
  if (import.meta.env.DEV && basePath(location.pathname) === '/soloq-lab') return <SoloQueueLabPage />;
  return <FloatingNotificationsProvider><SeasonNotificationsProvider><AppContent /></SeasonNotificationsProvider></FloatingNotificationsProvider>;
}

function AppContent() {
  const openSeasonNotice = useSeasonNotice();
  const { t, language } = useLocale();
  const session = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    if (!session.profile || !pendingCompanionLink()) return;
    const target = localizedPath(companionSettingsPath, language);
    if (location.pathname + location.search !== target) navigate(target, { replace: true });
  }, [session.profile?.id]);
  useEffect(() => {
    const pathname = localizedPath(location.pathname, language);
    const homepage = localizedPath('/', language) as keyof typeof pageTitles;
    const isPublicPage = Object.hasOwn(pageTitles, pathname);
    const isKnownRoute = Object.hasOwn(pageTitles, pathname) || internalRoutes.includes(basePath(pathname)) || basePath(pathname) === '/how-it-works';
    const isPlayerProfile = /^\/player\/[^/]+\/(?:[^/]+\/)?[^/]+$/.test(basePath(pathname))
      || (standingsEnabled && basePath(pathname) === '/leaderboard/player');
    const title = isPlayerProfile ? `${t('leaderboardViewProfile')} | rbgs.io`
      : basePath(pathname) === '/match-history' ? `${t('navigationHistory')} | rbgs.io`
      : isKnownRoute ? pageTitles[pathname as keyof typeof pageTitles] ?? pageTitles[homepage] : `${t('notFoundHeading')} | rbgs.io`;
    document.title = title;
    document.querySelector('meta[name="robots"]')?.setAttribute('content', isPublicPage ? 'index, follow' : 'noindex, follow');
    document.querySelector('meta[property="og:title"]')?.setAttribute('content', title);
    document.querySelector('meta[name="twitter:title"]')?.setAttribute('content', title);
    const description = isPlayerProfile ? t('leaderboardProfileMatches')
      : basePath(pathname) === '/match-history' ? t('historyIntroNew')
      : isKnownRoute ? pageDescriptions[pathname as keyof typeof pageDescriptions] ?? pageDescriptions[homepage] : t('notFoundHeading');
    document.querySelector('meta[property="og:locale"]')?.setAttribute('content', languageLocales[language].replace('-', '_'));
    document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link => link.remove());
    for (const selector of ['meta[name="description"]', 'meta[property="og:description"]', 'meta[name="twitter:description"]']) {
      document.querySelector(selector)?.setAttribute('content', description);
    }
    if (isPublicPage) {
      const url = new URL(pathname, 'https://rbgs.io').href;
      let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.append(canonical);
      }
      canonical.href = url;
      let socialUrl = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
      if (!socialUrl) {
        socialUrl = document.createElement('meta');
        socialUrl.setAttribute('property', 'og:url');
        document.head.append(socialUrl);
      }
      socialUrl.content = url;
      for (const [code, path] of [...languages.map(code => [code, localizedPath(pathname, code)]), ['x-default', localizedPath(pathname, 'en')]]) {
        const alternate = document.createElement('link');
        alternate.rel = 'alternate';
        alternate.hreflang = code;
        alternate.href = new URL(path, 'https://rbgs.io').href;
        document.head.append(alternate);
      }
    } else {
      document.querySelector('link[rel="canonical"]')?.remove();
      document.querySelector('meta[property="og:url"]')?.remove();
    }
  }, [location.pathname, language]);
  useEffect(() => {
    setMenuOpen(false);
    const frame = requestAnimationFrame(() => {
      if (location.hash === '#how-it-works') {
        const scroller = document.getElementById('page-scroll');
        const target = document.getElementById('how-it-works');
        if (scroller && target) {
          const viewportTop = scroller.getBoundingClientRect().top;
          const destination = scroller.scrollTop + target.getBoundingClientRect().top - viewportTop;
          scroller.scrollTo({ top: destination, behavior: 'instant' });
        }
      } else {
        document.getElementById('page-scroll')?.scrollTo(0, 0);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);
  return <AvatarPreferenceProvider key={session.profile?.id ?? "anonymous"} accountId={session.profile?.id ?? null}><AuthenticatedSoloQueue accountId={session.profile?.id ?? null}><AuthenticatedPremadeQueue accountId={session.profile?.id ?? null}><AuthenticatedLobby accountId={session.profile?.id ?? null}><div className="app-shell">
    <header className="header"><Link className="brand" to="/">{t('appName')}</Link>
      <PlayerLookup compact key={location.pathname} onFocus={() => setMenuOpen(false)} />
      <button type="button" className="menu-toggle" aria-label={t('navigationMenu')} aria-expanded={menuOpen} aria-controls="main-navigation" onClick={() => setMenuOpen(open => !open)}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          {menuOpen ? <path d="m6 6 12 12M6 18 18 6" /> : <path d="M4 6h16M4 12h16M4 18h16" />}
        </svg>
      </button>
      <nav id="main-navigation" className={menuOpen ? 'main-navigation is-open' : 'main-navigation'} aria-label={t('navigationLabel')}>
        <NavLink to="/leaderboard">{t('navigationLeaderboard')}</NavLink>
        <NavLink to="/downloads">{t('navigationDownloads')}</NavLink>
        <Link to="/#how-it-works">{t('navigationGuide')}</Link>
        <a className="nav-community" href="https://discord.gg/RfBgfszUPM" target="_blank" rel="noopener noreferrer">{t('navigationCommunity')}<img src="/external-link.svg" width="14" height="14" alt="" aria-hidden="true" /></a>
        {(session.profile?.role === 'MODERATOR' || session.profile?.role === 'ADMIN') && <NavLink className="nav-moderator" to="/moderator">{t('navigationModerator')}</NavLink>}
        <PlayerLookup key={location.pathname} />
        <NavLink className="nav-play" to="/play" onClick={event => { if (session.profile && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) openSeasonNotice(); }}>{t('navigationPlay')}</NavLink>
        {session.loading ? <span role="status">{t('authChecking')}</span> : session.profile
          ? <AccountMenu key={`${session.profile.id}:${location.pathname}`} accountId={session.profile.id} displayName={session.profile.displayName} onLogout={session.logout} />
          : <a className="nav-login" href={battleNetLoginPath}><img src="/battle-net.svg" width="20" height="20" alt="" />{t('navigationLogin')}</a>}
        <LanguageMenu />
      </nav>
    </header>
    {showWargamesNotice && <aside className="wargames-notice">
      <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9" /><path d="M12 11v5m0-9v.25" />
      </svg>
      <span><strong>{t('wargamesNoticeTitle')}</strong> {t('wargamesNoticeBody')}</span>
      <button type="button" className="wargames-dismiss" aria-label={t('seasonClose')} onClick={dismissWargamesNotice}>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M5 5l14 14M5 19L19 5" />
        </svg>
      </button>
    </aside>}
    <div id="page-scroll" className="page-scroll">
      <Routes location={{ ...location, pathname: basePath(location.pathname) }}><Route path="/" element={<Home {...session} />} />
        <Route path="/leaderboard" element={<Leaderboard />} />
        {standingsEnabled && <Route path="/leaderboard/player" element={<LeaderboardProfile />} />}
        <Route path="/player/:region/:name" element={<LeaderboardProfile />} />
        <Route path="/player/:region/:realm/:name" element={<LeaderboardProfile />} />
        <Route path="/downloads" element={<InfoPage heading="navigationDownloads" introduction="downloadsIntro"><div className="info-grid">
          <article><h2>{t('companionHeading')}</h2><p>{t('companionDescription')}</p>
            {session.profile && ['TESTER', 'MODERATOR', 'ADMIN'].includes(session.profile.role)
              ? <a className="button" href="https://github.com/gallardoS/companion.rbgs.io/releases/latest/download/rbgs.io-companion-setup.exe">{t('companionDownload')}</a>
              : <span className="availability">{t('releasePending')}</span>}
          </article>
          <article><h2>{t('addonHeading')}</h2><p>{t('addonDescription')}</p>
            {session.profile && ['TESTER', 'MODERATOR', 'ADMIN'].includes(session.profile.role)
              ? <a className="button" href="https://www.curseforge.com/wow/addons/rbgs-io" target="_blank" rel="noopener noreferrer">{t('companionDownload')}</a>
              : <span className="availability">{t('releasePending')}</span>}
          </article>
        </div><Link className="button" to="/#how-it-works">{t('navigationGuide')}</Link></InfoPage>} />
        <Route path="/how-it-works" element={<Navigate to={`${localizedPath('/', language)}#how-it-works`} replace />} />
        <Route path="/play" element={<PlayPage {...session} />} />
        <Route path="/account" element={session.loading ? null : session.profile
          ? <AccountRedirect key={session.profile.id} />
          : <Navigate to={localizedPath('/', language)} replace />} />
        <Route path="/match-history" element={session.profile
          ? <MatchHistory key={session.profile.id} />
          : <InfoPage heading="navigationHistory" introduction="historyIntro"><p role={session.authError ? 'alert' : 'status'}>{t(session.loading ? 'authChecking' : session.authError ? 'authError' : 'historySignIn')}</p>{!session.loading && <BattleNetLoginButton />}</InfoPage>} />
        <Route path="/my-group" element={<GroupRedirect />} />
        <Route path="/settings" element={<InfoPage heading="navigationSettings">{session.loading ? <p role="status">{t('authChecking')}</p> : session.profile
          ? <Settings key={session.profile.id} accountId={session.profile.id}
            displayName={session.profile.displayName} onLogout={session.logout} /> : <BattleNetLoginButton />}</InfoPage>} />
        <Route path="/moderator" element={session.loading
          ? <InfoPage heading="navigationModerator"><p role="status">{t('authChecking')}</p></InfoPage>
          : (session.profile?.role === 'MODERATOR' || session.profile?.role === 'ADMIN')
            ? <InfoPage heading="navigationModerator"><div className="profile-settings"><ModeratorMatches key={session.profile.id} accountId={session.profile.id} /></div></InfoPage>
            : <Navigate to={localizedPath('/', language)} replace />} />
        <Route path="/status" element={<Status />} /><Route path="*" element={<NotFound />} /></Routes>
      {session.profile && (session.profile.role === 'TESTER' || session.profile.role === 'MODERATOR' || session.profile.role === 'ADMIN') &&
        <TesterPopup key={session.profile.id} accountId={session.profile.id} />}
      <div className="back-to-top-anchor"><BackToTop /></div>
      <footer className="footer"><span className="brand">{t('appName')}</span><Link to="/status">{t('navigationStatus')}</Link></footer>
    </div>
  </div><PlayActivityNotice /></AuthenticatedLobby></AuthenticatedPremadeQueue></AuthenticatedSoloQueue></AvatarPreferenceProvider>;
}

function AccountRedirect() {
  const { language } = useLocale();
  const navigate = useNavigate();
  useEffect(() => {
    const controller = new AbortController();
    async function redirect() {
      let target = '/';
      try {
        const response = await fetch('/api/v1/me/play-character', { cache: 'no-store', signal: controller.signal });
        if (response.ok) {
          const body = await response.text();
          const selection = body ? JSON.parse(body) : null;
          target = playerProfilePath(selection?.region, selection?.name) ?? '/play';
        }
      } catch {
        // A failed lookup does not mean the player has no character.
      }
      if (!controller.signal.aborted) navigate(localizedPath(target, language), { replace: true });
    }
    void redirect();
    return () => controller.abort();
  }, [language, navigate]);
  return null;
}

function GroupRedirect() {
  const { language, t } = useLocale();
  const navigate = useNavigate();
  useEffect(() => { navigate(`${localizedPath('/play', language)}?mode=premade`, { replace: true }); }, [language, navigate]);
  return <main className="content"><Link to="/play?mode=premade">{t('premadeHeading')}</Link></main>;
}

function InfoPage({ heading, introduction, children }: { heading: MessageKey; introduction?: MessageKey; children: React.ReactNode }) {
  const { t } = useLocale();
  return <main className="content info-page"><h1><BrandText text={t(heading)} /></h1>{introduction && <p className="page-introduction"><BrandText text={t(introduction)} /></p>}{children}</main>;
}

