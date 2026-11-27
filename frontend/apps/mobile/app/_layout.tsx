import { useCallback, useEffect, useState } from 'react'
import { Slot, usePathname, useRouter } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useColorScheme, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ApiError } from '@lifeflow/api-client'
import { isConnectionFailure } from '@lifeflow/api-client/offline'
import { planningText } from '@lifeflow/localization/planning'
import { api } from '../src/api'
import '../src/i18n'
import { AuthScreen } from '../src/AuthScreen'
import { Button, Busy, Label, Notice, Palette, SessionExit, Sheet, darkPalette, lightPalette, styles, useDirection } from '../src/ui'
import { TaskSheet } from '../src/TasksScreen'
import { SyncNotice } from '../src/SyncNotice'
import { IncomingShare } from '../src/IncomingShare'

const client = new QueryClient({
  defaultOptions: {
    queries: { networkMode: 'always', retry: (attempt, error) => attempt === 0 && (!(error instanceof ApiError) || error.status >= 500) },
    mutations: { networkMode: 'always' }
  }
})
const nav = [
  { path: '/', label: 'today' }, { path: '/inbox', label: 'inbox' },
  { path: '/calendar', label: 'navCalendar' }, { path: '/spaces', label: 'spaces' }, { path: '/more', label: 'navMore' }
] as const

export default function Layout() {
  return <QueryClientProvider client={client}><SafeAreaProvider><SessionLayout /></SafeAreaProvider></QueryClientProvider>
}

function SessionLayout() {
  const [session, setSession] = useState<'loading' | 'active' | 'guest'>('loading')
  const [error, setError] = useState<unknown>()
  const [quick, setQuick] = useState(false)
  const [quickTypes, setQuickTypes] = useState(false)
  const router = useRouter()
  const path = usePathname()
  const { t, i18n } = useTranslation()
  const s = planningText(i18n.language)
  const direction = useDirection()
  const system = useColorScheme()
  const cache = useQueryClient()
  const settings = useQuery({ queryKey: ['preferences'], queryFn: api.preferences, enabled: session === 'active' })
  const theme = settings.data?.theme ?? 'system'
  const dark = theme === 'dark' || (theme === 'system' && system === 'dark')
  const palette = dark ? darkPalette : lightPalette

  async function check() {
    setError(undefined)
    setSession('loading')
    try { await api.refresh(); setSession('active') }
    catch (problem) {
      if (isConnectionFailure(problem) && await api.resumeOffline()) { setSession('active'); return }
      if (!(problem instanceof ApiError && problem.status === 401)) setError(problem)
      setSession('guest')
    }
  }
  useEffect(() => { void check() }, [])
  useEffect(() => {
    if (settings.data?.language) void i18n.changeLanguage(settings.data.language)
  }, [settings.data?.language, i18n])
  const leave = useCallback(() => {
    setQuick(false)
    setQuickTypes(false)
    cache.clear()
    setSession('guest')
  }, [cache])
  useEffect(() => api.onSessionExpired(leave), [leave])

  return <Palette.Provider value={palette}><SessionExit.Provider value={leave}>
    <SafeAreaView style={{ flex: 1, direction, backgroundColor: palette.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      {session === 'loading' && <Busy />}
      {session === 'guest' && <>
        {error !== undefined && <View style={{ paddingHorizontal: 18 }}><Notice error={error} />
          <Button title={t('retry')} secondary action={() => void check()} /></View>}
        <AuthScreen loggedIn={() => setSession('active')} />
      </>}
      {session === 'active' && <>
        <View style={[styles.row, { paddingHorizontal: 18, paddingVertical: 8, borderBottomWidth: 1, borderColor: palette.border }]}>
          <Label kind="heading">LifeFlow</Label>
          <View style={styles.wrap}>
            <Button title={t('quickAdd')} action={() => setQuick(true)} />
            <Button title="+" secondary action={() => setQuickTypes(true)} label={s.quickTypes} />
          </View>
        </View>
        <SyncNotice />
        <IncomingShare />
        <View style={{ flex: 1 }}><Slot /></View>
        <View style={[styles.row, { paddingHorizontal: 9, paddingVertical: 8, borderTopWidth: 1, borderColor: palette.border }]}>
          {nav.map(item => <View key={item.path} style={{ flex: 1 }}><Button title={t(item.label)} secondary={path !== item.path}
            selected={path === item.path} action={() => router.replace(item.path)} /></View>)}
        </View>
      </>}
      {session === 'active' && quick && <TaskSheet close={() => setQuick(false)} saved={() => {
        void cache.invalidateQueries({ queryKey: ['tasks'] }); setQuick(false)
      }} />}
      {session === 'active' && quickTypes && <Sheet title={s.quickTypes} close={() => setQuickTypes(false)}>
        {([
          [s.event, '/calendar', { new: 'event' }],
          [s.notes, '/library', { section: 'notes', new: 'note' }],
          [s.link, '/library', { section: 'resources', new: 'link' }],
          [s.file, '/library', { section: 'resources', new: 'file' }],
          [s.habit, '/productivity', { section: 'habits', new: 'habit' }],
          [s.project, '/productivity', { section: 'projects', new: 'project' }],
          [s.goal, '/productivity', { section: 'goals', new: 'goal' }],
          [s.newReminder, '/notifications', { new: 'reminder' }]
        ] as const).map(([title, pathname, params]) => <Button key={title} title={title} secondary
          action={() => { setQuickTypes(false); router.push({ pathname, params }) }} />)}
      </Sheet>}
    </SafeAreaView>
  </SessionExit.Provider></Palette.Provider>
}
