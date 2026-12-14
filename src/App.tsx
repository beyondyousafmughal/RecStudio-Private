import { useState, useCallback, useEffect, useMemo, useRef } from 'react'
import {
  Smartphone,
  Monitor,
  Sparkles,
  Download,
  Camera,
  AppWindow,
  Box,
  ArrowLeft,
  Settings,
  Video,
  RotateCcw,
  X,
} from 'lucide-react'
import TitleBar, { MainWorkspaceView } from './components/TitleBar'
import CaptureView from './components/CaptureView'
import LibraryView from './components/LibraryView'
import EditorView, { EditorCommandBridge } from './components/EditorView'
import CommandPalette, { CommandAction } from './components/CommandPalette'
import ErrorBoundary from './components/ErrorBoundary'
import SettingsModal, {
  ActiveProjectMotionState,
  SettingsTabId,
} from './components/SettingsModal'
import PerformanceModeModal, {
  type PerformanceMode,
  type PerformanceModeSpecs,
} from './components/PerformanceModeModal'
import { APP_HANDLE } from './constants/brand'
import {
  applyDocumentAccent,
  applyDocumentTheme,
  loadStudioPreferences,
  normalizeStudioPreferences,
} from './utils/libraryStore'

export default function App() {
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsInitialTab, setSettingsInitialTab] = useState<SettingsTabId | null>(null)
  const [perfState, setPerfState] = useState<{
    mode: PerformanceMode
    needsOnboarding: boolean
    recommendedMode: PerformanceMode
    specs: PerformanceModeSpecs
  }>(() => {
    let cachedMode: PerformanceMode = 'normal'
    try {
      const c = localStorage.getItem('recstudio_perf_mode_cache')
      if (c === 'advanced' || c === 'normal') cachedMode = c
    } catch {
      // ignore
    }
    return {
      mode: cachedMode,
      needsOnboarding: false,
      recommendedMode: 'normal',
      specs: { ramGB: 8, cpuCores: 4, gpuLabel: 'CPU Only' },
    }
  })
  const [updateBanner, setUpdateBanner] = useState<{
    phase: 'available' | 'downloading' | 'downloaded' | 'error'
    version: string
    percent: number
    errorMessage?: string
    dismissed?: boolean
  } | null>(null)
  const openSettingsModal = (tab?: SettingsTabId) => {
    setSettingsInitialTab(tab ?? null)
    setSettingsOpen(true)
  }

  // Load persisted Performance Mode & hardware recommendation on mount
  useEffect(() => {
    window.electronAPI
      ?.getPerformanceMode?.()
      .then((info) => {
        if (!info) return
        setPerfState({
          mode: info.mode,
          needsOnboarding: Boolean(info.needsOnboarding),
          recommendedMode: info.recommendedMode,
          specs: info.specs,
        })
        document.documentElement.setAttribute('data-perf-mode', info.mode)
        try {
          localStorage.setItem('recstudio_perf_mode_cache', info.mode)
        } catch {
          // ignore
        }
      })
      .catch(() => {})

    const offPerf = window.electronAPI?.onPerformanceModeChanged?.((payload) => {
      if (payload?.mode) {
        setPerfState((prev) => ({
          ...prev,
          mode: payload.mode,
          needsOnboarding: false,
        }))
        document.documentElement.setAttribute('data-perf-mode', payload.mode)
        try {
          localStorage.setItem('recstudio_perf_mode_cache', payload.mode)
        } catch {
          // ignore
        }
      }
    })
    return () => {
      offPerf?.()
    }
  }, [])

  const handleCompleteOnboarding = useCallback(async (chosenMode: PerformanceMode) => {
    await window.electronAPI?.setPerformanceMode?.(chosenMode, false)
    document.documentElement.setAttribute('data-perf-mode', chosenMode)
    try {
      localStorage.setItem('recstudio_perf_mode_cache', chosenMode)
    } catch {
      // ignore
    }
    setPerfState((prev) => ({
      ...prev,
      mode: chosenMode,
      needsOnboarding: false,
    }))
  }, [])

  // Listen for packaged app GitHub Release auto-update events
  useEffect(() => {
    const syncInitial = async () => {
      try {
        const st = await window.electronAPI?.getUpdaterStatus?.()
        if (!st) return
        if (st.status === 'available' && st.version) {
          setUpdateBanner({ phase: 'available', version: st.version, percent: 0 })
        } else if (st.status === 'downloading') {
          setUpdateBanner({
            phase: 'downloading',
            version: st.version || '',
            percent: st.percent ?? 0,
          })
        } else if (st.status === 'downloaded' && st.version) {
          setUpdateBanner({ phase: 'downloaded', version: st.version, percent: 100 })
        }
      } catch {
        // ignore
      }
    }
    syncInitial()

    const offAvail = window.electronAPI?.onUpdateAvailable?.((info) => {
      setUpdateBanner({ phase: 'available', version: info.version, percent: 0, dismissed: false })
    })
    const offProg = window.electronAPI?.onUpdateDownloadProgress?.((p) => {
      setUpdateBanner((prev) => ({
        phase: 'downloading',
        version: prev?.version || '',
        percent: Math.max(0, Math.min(100, Math.round(p.percent))),
        dismissed: false,
      }))
    })
    const offDone = window.electronAPI?.onUpdateDownloaded?.((info) => {
      setUpdateBanner({
        phase: 'downloaded',
        version: info.version || '',
        percent: 100,
        dismissed: false,
      })
    })
    const offErr = window.electronAPI?.onUpdateError?.((info) => {
      setUpdateBanner((prev) => ({
        phase: 'error',
        version: prev?.version || '',
        percent: prev?.percent ?? 0,
        errorMessage: info?.message || 'Update download failed.',
        dismissed: false,
      }))
    })
    return () => {
      offAvail?.()
      offProg?.()
      offDone?.()
      offErr?.()
    }
  }, [])
  const [activeEditorMotion, setActiveEditorMotion] =
    useState<ActiveProjectMotionState | null>(null)
  const [editorSession, setEditorSession] = useState<{
    videoPath: string
    eventsPath: string
  } | null>(null)
  const [activeMainTab, setActiveMainTab] = useState<MainWorkspaceView>('library')
  const [librarySidebarOpen, setLibrarySidebarOpen] = useState(true)

  const editorCommandsRef = useRef<EditorCommandBridge | null>(null)

  // Hydrate userData/settings.json without redundant disk write or duplicate matchMedia listener
  useEffect(() => {
    const initialPrefs = loadStudioPreferences()
    applyDocumentTheme(initialPrefs.themeMode)
    applyDocumentAccent(initialPrefs.accentColor)

    window.electronAPI
      ?.loadAppSettings?.()
      .then((diskPrefs) => {
        if (diskPrefs && typeof diskPrefs === 'object') {
          const normalized = normalizeStudioPreferences(diskPrefs)
          applyDocumentTheme(normalized.themeMode)
          applyDocumentAccent(normalized.accentColor)
          try {
            localStorage.setItem('recstudio_studio_preferences_v1', JSON.stringify(normalized))
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {})
  }, [])

  const openEditorForSession = useCallback((videoPath: string, eventsPath: string) => {
    window.electronAPI?.setMode?.('editor')
    setEditorSession((prev) => {
      if (prev && prev.videoPath === videoPath && prev.eventsPath === eventsPath) {
        return prev
      }
      return { videoPath, eventsPath }
    })
  }, [])

  const handleBackToLibrary = useCallback(() => {
    window.electronAPI?.setMode?.('recorder')
    setEditorSession(null)
  }, [])

  const handleReturnToDock = useCallback(() => {
    window.electronAPI?.returnToDock?.()
  }, [])

  useEffect(() => {
    const onReset = () => handleBackToLibrary()
    window.addEventListener('recstudio:back-to-recorder', onReset)
    return () => window.removeEventListener('recstudio:back-to-recorder', onReset)
  }, [handleBackToLibrary])

  // Pull any pending finalized recording on mount + listen to Dock / Stop navigation events
  useEffect(() => {
    window.electronAPI
      ?.getPendingEditorRecording?.()
      .then((pending) => {
        if (pending?.videoPath && pending?.eventsPath) {
          openEditorForSession(pending.videoPath, pending.eventsPath)
        }
      })
      .catch(() => {})

    if (!window.electronAPI?.onStudioNavigate) return
    return window.electronAPI.onStudioNavigate((payload) => {
      if (payload.view === 'editor' && payload.videoPath && payload.eventsPath) {
        openEditorForSession(payload.videoPath, payload.eventsPath)
      } else if (payload.view === 'library') {
        handleBackToLibrary()
      } else if (payload.view === 'settings') {
        setSettingsOpen(true)
      }
    })
  }, [openEditorForSession, handleBackToLibrary])

  // Global Ctrl+K shortcut for Command Palette
  useEffect(() => {
    if (perfState.needsOnboarding || settingsOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [perfState.needsOnboarding, settingsOpen])

  // Forward global Ctrl+Shift+R hotkey while Studio window is active
  useEffect(() => {
    if (!window.electronAPI?.onToggleRecordingHotkey || perfState.needsOnboarding || settingsOpen) return
    return window.electronAPI.onToggleRecordingHotkey(() => {
      handleReturnToDock()
    })
  }, [handleReturnToDock, perfState.needsOnboarding, settingsOpen])

  const commandActions = useMemo<CommandAction[]>(() => {
    const isNormal = perfState.mode === 'normal'
    if (editorSession) {
      return [
        ...(!isNormal
          ? [
              {
                id: 'toggle-shorts',
                label: 'Toggle 9:16 Shorts Mode',
                category: 'Editor Aspect Ratio',
                icon: <Smartphone className="w-4 h-4" />,
                onRun: () => editorCommandsRef.current?.toggleShortsMode(),
              },
              {
                id: 'aspect-16-9',
                label: 'Switch to 16:9 Landscape',
                category: 'Editor Aspect Ratio',
                icon: <Monitor className="w-4 h-4" />,
                onRun: () => editorCommandsRef.current?.setAspectRatio('16:9'),
              },
              {
                id: 'apply-preset',
                label: 'Apply Saved Brand Preset',
                category: 'Styling',
                icon: <Sparkles className="w-4 h-4" />,
                onRun: () => editorCommandsRef.current?.applyBrandPreset(),
              },
            ]
          : []),
        {
          id: 'toggle-editor-webcam',
          label: 'Toggle Webcam Bubble',
          category: 'Editor Overlay',
          icon: <Camera className="w-4 h-4" />,
          onRun: () => editorCommandsRef.current?.toggleWebcam(),
        },
        ...(!isNormal
          ? [
              {
                id: 'toggle-window-frame',
                label: 'Toggle macOS Glass Window Frame',
                category: 'Editor Frame',
                icon: <AppWindow className="w-4 h-4" />,
                onRun: () => editorCommandsRef.current?.toggleWindowFrame(),
              },
              {
                id: 'toggle-3d-tilt',
                label: 'Toggle Dynamic 3D Tilt',
                category: 'Editor Frame',
                icon: <Box className="w-4 h-4" />,
                onRun: () => editorCommandsRef.current?.toggleDynamicTilt(),
              },
            ]
          : []),
        {
          id: 'export-mp4',
          label: 'Export H.264 MP4',
          category: 'Export',
          icon: <Download className="w-4 h-4" />,
          onRun: () => editorCommandsRef.current?.exportMp4(),
        },
        {
          id: 'open-editor-settings',
          label: isNormal ? 'Open Studio Settings' : 'Open Motion & Studio Settings',
          category: 'Preferences',
          icon: <Settings className="w-4 h-4" />,
          onRun: () => setSettingsOpen(true),
        },
        {
          id: 'new-recording',
          label: 'Record New (Floating Dock)',
          category: 'Navigation',
          shortcut: 'Ctrl+Shift+R',
          icon: <Video className="w-4 h-4 text-[#FF3B4E]" />,
          onRun: handleReturnToDock,
        },
        {
          id: 'back-library',
          label: 'Back to Library',
          category: 'Navigation',
          icon: <ArrowLeft className="w-4 h-4" />,
          onRun: handleBackToLibrary,
        },
      ]
    }

    return [
      {
        id: 'record-new',
        label: 'Record new (Launch Floating Dock)',
        category: 'Recorder',
        shortcut: 'Ctrl+Shift+R',
        icon: <Video className="w-4 h-4 text-[#EF4444]" />,
        onRun: handleReturnToDock,
      },
      {
        id: 'open-settings',
        label: 'Open Studio Settings',
        category: 'Preferences',
        icon: <Settings className="w-4 h-4" />,
        onRun: () => setSettingsOpen(true),
      },
    ]
  }, [editorSession, perfState.mode, handleBackToLibrary, handleReturnToDock])

  return (
    <div className="studio-light-root bento-canvas-bg flex flex-col h-screen w-screen bg-[#0A0B0D] text-[#F4F4F5] overflow-hidden relative">

      {!editorSession && (
        <TitleBar
          activeView={activeMainTab}
          onChangeView={setActiveMainTab}
          sidebarOpen={librarySidebarOpen}
          onToggleSidebar={() => setLibrarySidebarOpen((v) => !v)}
          onOpenCommandPalette={() => setPaletteOpen(true)}
          onLaunchFloatingDock={handleReturnToDock}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        actions={commandActions}
      />

      <SettingsModal
        open={settingsOpen}
        onClose={() => {
          setSettingsOpen(false)
          setSettingsInitialTab(null)
        }}
        initialTab={
          settingsInitialTab ??
          (editorSession && perfState.mode !== 'normal' ? 'motion' : 'general')
        }
        activeProjectMotion={
          editorSession && perfState.mode !== 'normal' ? activeEditorMotion : null
        }
        performanceMode={perfState.mode}
      />

      {perfState.needsOnboarding && (
        <PerformanceModeModal
          recommendedMode={perfState.recommendedMode}
          specs={perfState.specs}
          onComplete={handleCompleteOnboarding}
        />
      )}

      {updateBanner && !updateBanner.dismissed && (
        <div className="fixed bottom-4 right-4 z-50 w-[320px] p-3.5 bento-island bg-[#111215] text-[#F4F4F6] space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    updateBanner.phase === 'downloaded'
                      ? 'bg-[#34D399]'
                      : updateBanner.phase === 'error'
                      ? 'bg-[#EF4444]'
                      : 'bg-white/80'
                  }`}
                />
                <div className="text-[13px] font-semibold text-white truncate">
                  {updateBanner.phase === 'downloaded'
                    ? `${APP_HANDLE} v${updateBanner.version || 'Update'} ready`
                    : updateBanner.phase === 'downloading'
                    ? `Downloading v${updateBanner.version || 'update'}…`
                    : updateBanner.phase === 'error'
                    ? 'Update error'
                    : `${APP_HANDLE} v${updateBanner.version} is available`}
                </div>
              </div>
              <div className="text-[11px] font-mono text-[#8B8E98] mt-1 truncate">
                {updateBanner.phase === 'downloaded'
                  ? `Restart ${APP_HANDLE} to finish installing the update.`
                  : updateBanner.phase === 'downloading'
                  ? `${updateBanner.percent}% downloaded`
                  : updateBanner.phase === 'error'
                  ? updateBanner.errorMessage || 'Failed to download update.'
                  : 'A newer release is ready from GitHub.'}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setUpdateBanner((prev) => (prev ? { ...prev, dismissed: true } : null))
              }
              title="Dismiss"
              className="mac-toolbar-btn w-6 h-6 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {updateBanner.phase === 'downloading' ? (
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[var(--accent)] export-progress-shimmer transition-all duration-150"
                style={{ width: `${updateBanner.percent}%` }}
              />
            </div>
          ) : updateBanner.phase === 'downloaded' ? (
            <button
              type="button"
              onClick={() => {
                window.electronAPI?.installUpdate?.()?.catch((err) => {
                  setUpdateBanner((prev) =>
                    prev
                      ? {
                          ...prev,
                          phase: 'error',
                          errorMessage: err instanceof Error ? err.message : 'Failed to install update.',
                        }
                      : null
                  )
                })
              }}
              className="btn-studio-primary w-full h-[28px] px-3 text-[12px]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart &amp; Update</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                window.electronAPI?.downloadUpdate?.()?.catch((err) => {
                  setUpdateBanner((prev) =>
                    prev
                      ? {
                          ...prev,
                          phase: 'error',
                          errorMessage: err instanceof Error ? err.message : 'Download failed.',
                        }
                      : null
                  )
                })
              }}
              className="btn-studio-primary w-full h-[28px] px-3 text-[12px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{updateBanner.phase === 'error' ? 'Retry' : 'Download'}</span>
            </button>
          )}
        </div>
      )}

      <ErrorBoundary
        title="Application Error"
        onBack={editorSession ? handleBackToLibrary : undefined}
      >
        <div
          key={editorSession ? `editor-${editorSession.videoPath}` : `workspace-${activeMainTab}`}
          className="flex-1 flex flex-col min-h-0 animate-view-enter"
        >
          {editorSession ? (
            <ErrorBoundary
              key={editorSession.videoPath}
              title="Editor failed to render"
              onBack={handleBackToLibrary}
            >
              <EditorView
                videoPath={editorSession.videoPath}
                eventsPath={editorSession.eventsPath}
                performanceMode={perfState.mode}
                onBack={handleBackToLibrary}
                onNewRecording={handleReturnToDock}
                onOpenCommandPalette={() => setPaletteOpen(true)}
                onOpenSettings={openSettingsModal}
                onActiveMotionChange={setActiveEditorMotion}
                onSwitchSession={openEditorForSession}
                onRegisterCommands={(cmds) => {
                  editorCommandsRef.current = cmds
                }}
              />
            </ErrorBoundary>
          ) : activeMainTab === 'capture' ? (
            <CaptureView
              performanceMode={perfState.mode}
              onRecordingSaved={openEditorForSession}
              onLaunchFloatingDock={handleReturnToDock}
            />
          ) : (
            <LibraryView
              sidebarOpen={librarySidebarOpen}
              onOpenEditor={openEditorForSession}
              onRecordNew={() => setActiveMainTab('capture')}
              onOpenSettings={() => openSettingsModal('general')}
            />
          )}
        </div>
      </ErrorBoundary>
    </div>
  )
}
