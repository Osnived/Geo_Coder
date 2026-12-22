import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'

import { useAppStore } from '@/app/store'
import type { AuthPort } from '@/domain/services/auth'
import { HomePage } from '@/features/auth/HomePage'
import { LoginPage } from '@/features/auth/LoginPage'
import { WelcomeToast } from '@/features/auth/WelcomeToast'
import { DataPanel } from '@/features/data/DataPanel'
import { ExportPanel } from '@/features/export/ExportPanel'
import { LoadingFallback, LoginIntro, usePrefersReducedMotion } from '@/features/loading'
import { MetricsPanel } from '@/features/metrics/MetricsPanel'
import { RecordsTable } from '@/features/results/RecordsTable'
import { SearchPanel } from '@/features/search/SearchPanel'
import { AiSettingsPanel } from '@/features/settings/AiSettingsPanel'

import { AuthProvider, useAuth } from './auth/AuthContext'
import { hasStoredSession } from './auth/hasStoredSession'
import { AppShell } from './AppShell'
import { NavigationProvider } from './navigation'
import type { Tab } from './tabs'

// Leaflet pesa lo suyo: solo se descarga al abrir las vistas que lo usan.
const ReviewPanel = lazy(() =>
  import('@/features/review/ReviewPanel').then((module) => ({ default: module.ReviewPanel })),
)
const GlobalMapPanel = lazy(() =>
  import('@/features/map/GlobalMapPanel').then((module) => ({ default: module.GlobalMapPanel })),
)
const QuickSearchPanel = lazy(() =>
  import('@/features/quick-search/QuickSearchPanel').then((module) => ({
    default: module.QuickSearchPanel,
  })),
)

function reloadPage() {
  window.location.reload()
}

/** Esqueleto inmediato; a los 15 s ofrece reintentar. */
function Skeleton({ variant }: { variant: 'app' | 'view' }) {
  return <LoadingFallback variant={variant} showSkeleton skeletonDelayMs={0} onRetry={reloadPage} />
}

function AuthenticatedApp({
  user,
  justSignedIn,
  onSignOut,
}: {
  user: { id: string; email: string; role: 'admin' | 'user' }
  justSignedIn: boolean
  onSignOut: () => void
}) {
  const hydrate = useAppStore((state) => state.hydrate)
  const isHydrated = useAppStore((state) => state.isHydrated)
  const reducedMotion = usePrefersReducedMotion()
  const [tab, setTab] = useState<Tab>('metrics')
  const [introFinished, setIntroFinished] = useState(false)
  const [welcomeDismissed, setWelcomeDismissed] = useState(false)

  useEffect(() => {
    void hydrate()
  }, [hydrate])

  // Con movimiento reducido no se retiene: la animación se salta de entrada.
  useEffect(() => {
    if (justSignedIn && reducedMotion) setIntroFinished(true)
  }, [justSignedIn, reducedMotion])

  const showIntro = justSignedIn && !reducedMotion && !introFinished
  const showWelcome = justSignedIn && !showIntro && !welcomeDismissed

  const finishIntro = useCallback(() => {
    setIntroFinished(true)
  }, [])

  const dismissWelcome = useCallback(() => {
    setWelcomeDismissed(true)
  }, [])

  const go = useCallback((next: Tab) => {
    setTab(next)
  }, [])

  const navigation = useMemo(() => ({ current: tab, go }), [tab, go])

  const welcome = showWelcome ? <WelcomeToast user={user} onClose={dismissWelcome} /> : null
  const intro = showIntro ? <LoginIntro onFinish={finishIntro} /> : null

  if (!isHydrated) {
    return (
      <>
        <Skeleton variant="app" />
        {welcome ? (
          <div className="fixed top-4 right-4 z-40 w-[min(22rem,calc(100vw-2rem))]">{welcome}</div>
        ) : null}
        {intro}
      </>
    )
  }

  return (
    <>
      <NavigationProvider value={navigation}>
        <AppShell tab={tab} onSelect={go} user={user} onSignOut={onSignOut} welcome={welcome}>
          {tab === 'metrics' ? <MetricsPanel /> : null}
          {tab === 'quick' ? (
            <Suspense fallback={<Skeleton variant="view" />}>
              <QuickSearchPanel />
            </Suspense>
          ) : null}
          {tab === 'data' ? <DataPanel /> : null}
          {tab === 'records' ? <RecordsTable /> : null}
          {tab === 'search' ? <SearchPanel /> : null}
          {tab === 'review' ? (
            <Suspense fallback={<Skeleton variant="view" />}>
              <ReviewPanel />
            </Suspense>
          ) : null}
          {tab === 'mapa' ? (
            <Suspense fallback={<Skeleton variant="view" />}>
              <GlobalMapPanel />
            </Suspense>
          ) : null}
          {tab === 'export' ? <ExportPanel /> : null}
          {tab === 'settings' ? <AiSettingsPanel /> : null}
        </AppShell>
      </NavigationProvider>
      {intro}
    </>
  )
}

function Root() {
  const { status, user, justSignedIn, signOut } = useAuth()
  const [publicView, setPublicView] = useState<'home' | 'login'>('home')

  if (status === 'loading') {
    // Sin sesion guardada no se dibuja la estructura privada.
    return hasStoredSession() ? (
      <Skeleton variant="app" />
    ) : (
      <LoadingFallback onRetry={reloadPage} />
    )
  }

  if (status === 'authenticated' && user) {
    return (
      <AuthenticatedApp
        user={user}
        justSignedIn={justSignedIn}
        onSignOut={() => {
          setPublicView('home')
          void signOut()
        }}
      />
    )
  }

  if (publicView === 'login') {
    return (
      <LoginPage
        onBack={() => {
          setPublicView('home')
        }}
      />
    )
  }

  return (
    <HomePage
      onSignIn={() => {
        setPublicView('login')
      }}
    />
  )
}

export function App({ authAdapter }: { authAdapter?: AuthPort | undefined } = {}) {
  return (
    <AuthProvider adapter={authAdapter}>
      <Root />
    </AuthProvider>
  )
}
