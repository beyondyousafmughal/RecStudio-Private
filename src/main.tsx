import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import FloatingHud from './components/FloatingHud'
import FloatingDock from './components/FloatingDock'
import SourcePickerOverlay from './components/SourcePickerOverlay'
import TeleprompterWindow from './components/TeleprompterWindow'
import AnnotationOverlay from './components/AnnotationOverlay'
import ErrorBoundary from './components/ErrorBoundary'
import { APP_NAME } from './constants/brand'
import { initWindowThemeSync } from './utils/libraryStore'
import './index.css'

const PERF_MODE_CACHE_KEY = 'recstudio_perf_mode_cache'

function initWindowPerfModeSync() {
  if (typeof window === 'undefined') return
  let initialMode: 'normal' | 'advanced' = 'normal'
  try {
    const cached = localStorage.getItem(PERF_MODE_CACHE_KEY)
    if (cached === 'advanced' || cached === 'normal') {
      initialMode = cached
    }
  } catch {
    // ignore storage errors
  }
  document.documentElement.setAttribute('data-perf-mode', initialMode)
  window.electronAPI
    ?.getPerformanceMode?.()
    .then((info) => {
      if (info?.mode === 'normal' || info?.mode === 'advanced') {
        document.documentElement.setAttribute('data-perf-mode', info.mode)
        try {
          localStorage.setItem(PERF_MODE_CACHE_KEY, info.mode)
        } catch {
          // ignore
        }
      }
    })
    .catch(() => {})
  window.electronAPI?.onPerformanceModeChanged?.((payload) => {
    if (payload?.mode === 'normal' || payload?.mode === 'advanced') {
      document.documentElement.setAttribute('data-perf-mode', payload.mode)
      try {
        localStorage.setItem(PERF_MODE_CACHE_KEY, payload.mode)
      } catch {
        // ignore
      }
    }
  })
}

initWindowThemeSync()
initWindowPerfModeSync()

const windowMode =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('mode')
    : null

if (
  windowMode === 'hud' ||
  windowMode === 'dock' ||
  windowMode === 'picker' ||
  windowMode === 'teleprompter' ||
  windowMode === 'annotate'
) {
  document.documentElement.classList.add('hud-window')
}

function renderRootView() {
  if (windowMode === 'dock') return <FloatingDock />
  if (windowMode === 'picker') return <SourcePickerOverlay />
  if (windowMode === 'hud') return <FloatingHud />
  if (windowMode === 'teleprompter') return <TeleprompterWindow />
  if (windowMode === 'annotate') return <AnnotationOverlay />
  return <App />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary title={`${APP_NAME} Runtime Error`} windowMode={windowMode ?? undefined}>
      {renderRootView()}
    </ErrorBoundary>
  </React.StrictMode>
)
