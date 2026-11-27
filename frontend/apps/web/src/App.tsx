import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Bell, CalendarDays, ChartNoAxesColumnIncreasing, FolderOpen, Layers3, LockKeyhole, LogOut, Menu, Plus, Settings2 } from 'lucide-react'
import { ApiError } from '@lifeflow/api-client'
import { isConnectionFailure } from '@lifeflow/api-client/offline'
import { dateInZone, rangeFor, shiftDay } from '@lifeflow/api-client/planning'
import { api } from './api'
import { AuthPage } from './AuthPage'
import { SpacesPage } from './SpacesPage'
import { TasksPage } from './TasksPage'
import { SettingsPage } from './SettingsPage'
import { CalendarPage } from './CalendarPage'
import { SketchHome, SketchMonth, SketchQuickAdd, useSketchText } from './SketchHome'
import { JournalPage } from './JournalPage'
import { SyncBanner } from './SyncBanner'
import './Planning.css'
import './Sketch.css'
import { Dialog, Loading, Message } from './ui'

const IslamicPage = lazy(() => import('./IslamicPage').then(module => ({ default: module.IslamicPage })))
const LibraryPage = lazy(() => import('./LibraryPage').then(module => ({ default: module.LibraryPage })))
const NotificationsPage = lazy(() => import('./NotificationsPage').then(module => ({ default: module.NotificationsPage })))
const ProductivityPage = lazy(() => import('./ProductivityPage').then(module => ({ default: module.ProductivityPage })))

export function App() {
  const [session, setSession] = useState<'checking' | 'active' | 'guest'>('checking')
  const [startupError, setStartupError] = useState<unknown>()
  const queryClient = useQueryClient()
  const { t } = useTranslation()
  const location = useLocation()
  const accountLink = location.pathname === '/verify-email' || location.pathname === '/reset-password'

  async function checkSession() {
    setStartupError(undefined)
    setSession('checking')
    try { await api.refresh(); setSession('active') }
    catch (error) {
      if (isConnectionFailure(error) && await api.resumeOffline()) { setSession('active'); return }
      if (!(error instanceof ApiError && error.status === 401)) setStartupError(error)
      setSession('guest')
    }
  }
  useEffect(() => { void checkSession() }, [])

  const leave = useCallback(() => {
    queryClient.clear()
    setSession('guest')
  }, [queryClient])
  useEffect(() => api.onSessionExpired(leave), [leave])

  if (session === 'checking' && !accountLink) return <main className="loading-screen"><Loading /></main>
  if (session === 'active' && !accountLink) return <Workspace leave={leave} />

  return <>
    {startupError !== undefined && <div className="connection-banner"><Message error={startupError} />
      <button className="secondary" type="button" onClick={() => void checkSession()}>{t('retry')}</button></div>}
    <Routes>
      <Route path="/login" element={<AuthPage key="login" mode="login" signedIn={() => setSession('active')} />} />
      <Route path="/register" element={<AuthPage key="register" mode="register" signedIn={() => setSession('active')} />} />
      <Route path="/forgot-password" element={<AuthPage key="forgot" mode="forgot" signedIn={() => setSession('active')} />} />
      <Route path="/verify-email" element={<AuthPage key="verify" mode="verify" signedIn={() => setSession('active')} />} />
      <Route path="/reset-password" element={<AuthPage key="reset" mode="reset" signedIn={() => setSession('active')} />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  </>
}

function Workspace({ leave }: { leave: () => void }) {
  const { t, i18n } = useTranslation()
  const copy = useSketchText()
  const location = useLocation()
  const [quickAdd, showQuickAdd] = useState(false)
  const [menu, showMenu] = useState(false)
  const [logoutError, setLogoutError] = useState<unknown>()
  const profile = useQuery({ queryKey: ['profile'], queryFn: api.profile })
  const preferences = useQuery({ queryKey: ['preferences'], queryFn: api.preferences })
  const zone = preferences.data?.timeZone
  const today = dateInZone(new Date(), zone)
  const nextWeek = shiftDay(rangeFor(today, 'week', preferences.data?.firstDayOfWeek).from, 7)
  const drawer = [
    { to: '/spaces', label: copy.sections, Icon: FolderOpen },
    { to: `/calendar?date=${nextWeek}&plan=1`, label: copy.week, Icon: CalendarDays },
    { to: '/month', label: copy.month, Icon: ChartNoAxesColumnIncreasing },
    { to: '/journal', label: copy.journal, Icon: LockKeyhole }
  ]
  const tabs = [
    { to: '/today', label: t('today'), Icon: CalendarDays },
    { to: '/tasks', label: t('tasks'), Icon: Layers3 },
    { to: '/calendar', label: t('navCalendar'), Icon: CalendarDays },
    { to: '/month', label: copy.progress, Icon: ChartNoAxesColumnIncreasing }
  ]

  useEffect(() => {
    if (!preferences.data) return
    const { theme, language } = preferences.data
    document.documentElement.dataset.theme = theme
    void i18n.changeLanguage(language)
  }, [preferences.data, i18n])

  useEffect(() => {
    const error = profile.error || preferences.error
    if (error instanceof ApiError && error.status === 401) leave()
  }, [profile.error, preferences.error, leave])

  async function signOut() {
    try { await api.logout(); leave() }
    catch (error) { setLogoutError(error) }
  }

  return <div className="sketch-workspace">
    <a className="skip-content" href="#workspace-main">{t('skipContent')}</a>
    <header className="sketch-header">
      <Link className="sketch-brand" to="/today">LifeFlow</Link>
      <div className="row-actions">
        <Link className="icon-button" to="/notifications" aria-label={t('navNotifications')}><Bell size={19} /></Link>
        <Link className="icon-button" to="/settings" aria-label={t('settings')}><Settings2 size={19} /></Link>
        <button type="button" className="icon-button sketch-menu-toggle" aria-label={t('menu')} aria-expanded={menu}
          onClick={() => showMenu(true)}><Menu size={23} /></button>
      </div>
    </header>
    <nav className="sketch-tabs" aria-label={t('workspace')}>
      {tabs.map(({ to, label, Icon }) => <NavLink key={to} to={to}><Icon size={18} />{label}</NavLink>)}
    </nav>
      <main className="workspace-content" id="workspace-main" tabIndex={-1}>
        <Message error={logoutError} />
        <SyncBanner />
        <Suspense fallback={<Loading />}><Routes>
          <Route path="/today" element={<SketchHome zone={zone} />} />
          <Route path="/inbox" element={<TasksPage key="inbox" baseView="inbox" />} />
          <Route path="/tasks" element={<TasksPage key="all" baseView="all" />} />
          <Route path="/spaces" element={<SpacesPage />} />
          <Route path="/calendar" element={<CalendarPage key={new URLSearchParams(location.search).get('plan') === '1' ? 'planner' : 'calendar'} />} />
          <Route path="/month" element={<SketchMonth zone={zone} />} />
          <Route path="/journal" element={<JournalPage />} />
          <Route path="/islamic" element={<IslamicPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/productivity" element={<ProductivityPage />} />
          <Route path="/notifications" element={<NotificationsPage key={location.search} />} />
          <Route path="/settings" element={<>
            <div className="filter-row sketch-utilities">
              <Link className="secondary" to="/inbox">{t('inbox')}</Link>
              <Link className="secondary" to="/islamic">{t('navIslamic')}</Link>
              <Link className="secondary" to="/library">{t('navLibrary')}</Link>
              <Link className="secondary" to="/productivity">{t('navProductivity')}</Link>
              <button className="secondary" type="button" onClick={() => void signOut()}><LogOut size={17} />{t('signOut')}</button>
            </div>
            <SettingsPage leave={leave} />
          </>} />
          <Route path="*" element={<Navigate to="/today" replace />} />
        </Routes></Suspense>
      </main>
    <button className="sketch-add" type="button" aria-label={t('quickAdd')} onClick={() => showQuickAdd(true)}><Plus size={28} /></button>
    {menu && <Dialog title={t('menu')} close={() => showMenu(false)} className="sketch-drawer">
      <nav aria-label={t('menu')}>
        {drawer.map(({ to, label, Icon }) => <Link key={to} to={to} onClick={() => showMenu(false)}><Icon size={21} />{label}</Link>)}
      </nav>
    </Dialog>}
    {quickAdd && <SketchQuickAdd zone={zone} defaultSpace={new URLSearchParams(location.search).get('space') ?? undefined}
      close={() => showQuickAdd(false)} />}
  </div>
}
