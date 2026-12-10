import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  Gauge,
  Info,
  KeyRound,
  Keyboard,
  Mic,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  User,
  Video,
  X,
} from 'lucide-react'
import { MOTION_PRESET_CONFIGS, MotionPresetId } from '../utils/autoZoom'
import { APP_HANDLE, APP_NAME } from '../constants/brand'
import {
  AppThemeMode,
  StudioPreferences,
  deriveProfileInitials,
  loadStudioPreferences,
  saveStudioPreferences,
} from '../utils/libraryStore'

export type SettingsTabId =
  | 'general'
  | 'recording'
  | 'motion'
  | 'transcription'
  | 'shortcuts'
  | 'account'

export interface ActiveProjectMotionState {
  autoAddZooms: boolean
  connectZooms: boolean
  motionPreset: MotionPresetId
  onChangeMotion: (patch: {
    autoAddZooms?: boolean
    connectZooms?: boolean
    motionPreset?: MotionPresetId
  }) => void
}

interface SettingsModalProps {
  open: boolean
  onClose: () => void
  initialTab?: SettingsTabId
  activeProjectMotion?: ActiveProjectMotionState | null
  performanceMode?: 'normal' | 'advanced'
}

type PermissionState = 'granted' | 'denied' | 'not-detected' | 'unavailable'

function AppleBlueSwitch({
  checked,
  onToggle,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean
  onToggle: () => void
  ariaLabel: string
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={ariaLabel}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onToggle()
      }}
      className={`toggle focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
        disabled
          ? 'bg-[#2C2C2E] border-white/10 opacity-45 cursor-not-allowed'
          : checked
          ? 'bg-[#2580FF] border-[#2580FF]/60'
          : 'bg-[#2C2C2E] border-white/10'
      }`}
    >
      <span className={`toggle-thumb ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
    </button>
  )
}

function InfoTooltipBadge({ text }: { text: string }) {
  const [hover, setHover] = useState(false)
  return (
    <div
      className="relative inline-flex items-center"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <Info
        className="w-3.5 h-3.5 text-[#EBEBF5]/38 hover:text-[#60A5FA] cursor-help transition-colors"
        strokeWidth={1.6}
      />
      {hover && (
        <div className="absolute left-0 top-full mt-2 w-60 p-2.5 rounded-xl bg-[#1A1A20] border border-white/[0.12] text-[11px] text-[#EBEBF5]/90 shadow-2xl z-30 pointer-events-none leading-relaxed">
          {text}
        </div>
      )}
    </div>
  )
}

function AppearanceCard({
  mode,
  label,
  selected,
  onSelect,
}: {
  mode: AppThemeMode
  label: string
  selected: boolean
  onSelect: () => void
}) {
  const renderMiniUi = (variant: 'light' | 'dark') => {
    const isLight = variant === 'light'
    return (
      <div
        className="w-full h-full flex flex-col p-1.5"
        style={{ backgroundColor: isLight ? '#F5F5F7' : '#111114' }}
      >
        <div className="flex items-center gap-0.5 mb-1">
          <span className="w-1 h-1 rounded-full" style={{ backgroundColor: '#FF5F57' }} />
          <span className="w-1 h-1 rounded-full" style={{ backgroundColor: '#FEBC2E' }} />
          <span className="w-1 h-1 rounded-full" style={{ backgroundColor: '#28C840' }} />
        </div>
        <div className="flex-1 flex gap-1 min-h-0">
          <div
            className="w-3.5 rounded-[3px] p-0.5 space-y-0.5"
            style={{ backgroundColor: isLight ? '#E5E7EB' : '#1C1C21' }}
          >
            <div
              className="h-0.5 w-full rounded-full"
              style={{ backgroundColor: isLight ? 'rgba(37, 128, 255, 0.7)' : '#2580FF' }}
            />
            <div
              className="h-0.5 w-2/3 rounded-full"
              style={{
                backgroundColor: isLight
                  ? 'rgba(156, 163, 175, 0.65)'
                  : 'rgba(255, 255, 255, 0.2)',
              }}
            />
          </div>
          <div
            className="flex-1 rounded-[3px] p-1 flex flex-col justify-between"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#18181D',
              border: isLight
                ? '1px solid rgba(0, 0, 0, 0.06)'
                : '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div
              className="h-1 w-4/5 rounded-full"
              style={{ backgroundColor: isLight ? '#CBD5E1' : '#2C2C34' }}
            />
            <div
              className="h-2.5 w-full rounded-[2px]"
              style={{
                backgroundColor: isLight ? '#DBEAFE' : 'rgba(37, 128, 255, 0.18)',
                border: isLight
                  ? '1px solid #93C5FD'
                  : '1px solid rgba(37, 128, 255, 0.45)',
              }}
            />
          </div>
        </div>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex flex-col items-center gap-1.5 group focus:outline-none"
    >
      <div
        className={`theme-preview-locked w-[82px] h-[54px] rounded-xl overflow-hidden relative border transition-all ${
          selected
            ? 'border-[#2580FF] ring-2 ring-[#2580FF]/35 shadow-[0_0_0_1px_rgba(37,128,255,0.4)]'
            : 'border-white/[0.12] group-hover:border-white/30'
        }`}
      >
        {mode === 'system' ? (
          <div className="w-full h-full relative">
            <div className="absolute inset-0" style={{ clipPath: 'inset(0 50% 0 0)' }}>
              {renderMiniUi('light')}
            </div>
            <div className="absolute inset-0" style={{ clipPath: 'inset(0 0 0 50%)' }}>
              {renderMiniUi('dark')}
            </div>
            <div
              className="absolute top-0 bottom-0 left-1/2 w-px"
              style={{ backgroundColor: 'rgba(148, 163, 184, 0.45)' }}
            />
          </div>
        ) : (
          renderMiniUi(mode)
        )}

        {selected && (
          <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-[#2580FF] text-white flex items-center justify-center shadow-md">
            <Check className="w-2.5 h-2.5" strokeWidth={2.75} />
          </div>
        )}
      </div>
      <span
        className={`text-[11px] font-medium transition-colors ${
          selected ? 'text-[#60A5FA]' : 'text-[#EBEBF5]/60 group-hover:text-white'
        }`}
      >
        {label}
      </span>
    </button>
  )
}

function PresetMiniPreview({ preset }: { preset: MotionPresetId }) {
  const isFocused = preset === 'focused'
  return (
    <div className="w-[78px] h-[50px] rounded-lg bg-[#1A1A1E] border border-white/[0.08] overflow-hidden relative shrink-0 select-none">
      <div
        className={`w-full h-full origin-center relative ${
          isFocused ? 'motion-focused-stage' : 'motion-cinematic-stage'
        }`}
      >
        <div className="h-2.5 px-1.5 flex items-center gap-0.5 bg-white/[0.04] border-b border-white/[0.06]">
          <span className="w-1 h-1 rounded-full bg-white/25" />
          <span className="w-1 h-1 rounded-full bg-white/20" />
          <span className="w-1 h-1 rounded-full bg-white/15" />
        </div>
        <div className="p-1.5 space-y-1">
          <div className="h-1.5 w-8 rounded-full bg-white/12" />
          <div className="flex items-center justify-between pt-0.5">
            <div className="h-2 w-6 rounded-[2px] bg-white/[0.07]" />
            <div className="w-5 h-2.5 rounded-[3px] bg-[#2580FF]/55 border border-[#60A5FA]/60 relative flex items-center justify-center">
              <span
                className={`absolute inset-0 rounded-[3px] border border-[#60A5FA] pointer-events-none ${
                  isFocused ? 'motion-focused-ring' : 'motion-cinematic-ring'
                }`}
              />
            </div>
          </div>
        </div>
      </div>

      <svg
        viewBox="0 0 18 22"
        className={`w-3.5 h-4 absolute top-0 left-0 pointer-events-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] ${
          isFocused ? 'motion-focused-cursor' : 'motion-cinematic-cursor'
        }`}
      >
        <path
          d="M2 1.5 L2 17 L6.2 13 L9.3 19.5 L11.8 18.2 L8.8 12 L14.5 11.5 Z"
          fill="#3B82F6"
          stroke="#FFFFFF"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

function PermissionBadge({ status }: { status: PermissionState }) {
  if (status === 'granted') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#30D158]" />
        Granted
      </span>
    )
  }
  if (status === 'denied') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-[#FF453A]/15 text-[#FF453A] border border-[#FF453A]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#FF453A]" />
        Denied
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[#EBEBF5]/55 border border-white/[0.08]">
      {status === 'not-detected' ? 'Not detected' : 'Status unavailable'}
    </span>
  )
}

export default function SettingsModal({
  open,
  onClose,
  initialTab = 'general',
  activeProjectMotion = null,
  performanceMode = 'advanced',
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTabId>(initialTab)
  const [prefs, setPrefs] = useState<StudioPreferences>(() => loadStudioPreferences())

  // Performance Mode state (fetched from main process)
  const [perfInfo, setPerfInfo] = useState<{
    mode: 'normal' | 'advanced'
    recommendedMode: 'normal' | 'advanced'
    specs: { ramGB: number; cpuCores: number; gpuLabel: string }
  }>({
    mode: performanceMode,
    recommendedMode: 'normal',
    specs: { ramGB: 8, cpuCores: 4, gpuLabel: 'CPU Only' },
  })
  const [pendingModeSwitch, setPendingModeSwitch] = useState<'normal' | 'advanced' | null>(null)
  const [restartingForMode, setRestartingForMode] = useState(false)
  const [modeSwitchError, setModeSwitchError] = useState<string | null>(null)
  const mountedRef = useRef(true)
  const permsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const groqStatusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isNormalMode = perfInfo.mode === 'normal'

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (permsTimerRef.current) clearTimeout(permsTimerRef.current)
      if (groqStatusTimerRef.current) clearTimeout(groqStatusTimerRef.current)
    }
  }, [])

  useEffect(() => {
    setPerfInfo((prev) =>
      prev.mode === performanceMode ? prev : { ...prev, mode: performanceMode }
    )
  }, [performanceMode])

  const [appInfo, setAppInfo] = useState<{
    recordingsDir: string
    projectsDir: string
    appName: string
    appVersion: string
  }>({
    recordingsDir: 'recordings/',
    projectsDir: 'recordings/exports/',
    appName: APP_NAME,
    appVersion: '1.0.0',
  })

  // Updates sub-modals & status
  const [checkingUpdates, setCheckingUpdates] = useState(false)
  const [updateStatusText, setUpdateStatusText] = useState('App is up to date.')
  const [updaterState, setUpdaterState] = useState<{
    status: 'idle' | 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'
    version?: string
    percent?: number
    error?: string
    releaseNotes?: string
  }>({ status: 'idle' })
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false)

  // Live OS / Device permissions state
  const [micPerm, setMicPerm] = useState<PermissionState>('unavailable')
  const [camPerm, setCamPerm] = useState<PermissionState>('unavailable')
  const [checkingPerms, setCheckingPerms] = useState(false)
  const [permHelperOpen, setPermHelperOpen] = useState(false)

  // AI Transcription (Groq Whisper) config
  const [groqApiKey, setGroqApiKey] = useState('')
  const [savedGroqApiKey, setSavedGroqApiKey] = useState('')
  const [showGroqKey, setShowGroqKey] = useState(false)
  const [groqModel, setGroqModel] = useState<'whisper-large-v3-turbo' | 'whisper-large-v3'>(
    'whisper-large-v3-turbo'
  )
  const [groqSaveStatus, setGroqSaveStatus] = useState<string | null>(null)

  // Cached Hardware GPU Encoder info (detected silently in background)
  const [hwEncoder, setHwEncoder] = useState<{
    loading: boolean
    available: boolean
    encoder: string
    label: string
  }>({
    loading: true,
    available: false,
    encoder: 'libx264',
    label: 'CPU (x264)',
  })

  const refreshHardwareEncoder = useCallback(async () => {
    try {
      const fetcher =
        window.electronAPI?.getHardwareEncoderInfo ?? window.electronAPI?.probeGpu
      if (!fetcher) {
        setHwEncoder({ loading: false, available: false, encoder: 'libx264', label: 'CPU (x264)' })
        return
      }
      const res = await fetcher()
      setHwEncoder({
        loading: false,
        available: Boolean(res?.available),
        encoder: res?.encoder || 'libx264',
        label: res?.label || 'CPU (x264)',
      })
    } catch {
      setHwEncoder({ loading: false, available: false, encoder: 'libx264', label: 'CPU (x264)' })
    }
  }, [])

  const refreshGroqConfig = useCallback(async () => {
    try {
      const cfg = await window.electronAPI?.getGroqConfig?.()
      if (!cfg) return
      const key = (cfg.apiKey || '').trim()
      setGroqApiKey(key)
      setSavedGroqApiKey(key)
      setGroqModel(cfg.model || 'whisper-large-v3-turbo')
    } catch {
      // ignore
    }
  }, [])

  const refreshStorageInfo = useCallback(async () => {
    try {
      const info = await window.electronAPI?.getAppStorageInfo?.()
      if (info) {
        setAppInfo(info)
        return
      }
      const dir = await window.electronAPI?.getRecordingsPath?.()
      if (dir) {
        setAppInfo((prev) => ({
          ...prev,
          recordingsDir: dir,
          projectsDir: `${dir.replace(/[\\/]+$/, '')}/exports`,
        }))
      }
    } catch {
      // ignore fallback
    }
  }, [])

  const checkMediaPermissions = useCallback(async () => {
    setCheckingPerms(true)
    try {
      const electronPerms = await window.electronAPI?.getMediaPermissions?.().catch(() => null)
      const devices = await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])
      const hasMicHw = devices.some((d) => d.kind === 'audioinput')
      const hasCamHw = devices.some((d) => d.kind === 'videoinput')

      const queryBrowserPerm = async (
        name: 'microphone' | 'camera',
        osStatus?: string,
        hasHw?: boolean
      ): Promise<PermissionState> => {
        if (osStatus === 'granted') return 'granted'
        if (osStatus === 'denied' || osStatus === 'restricted') return 'denied'
        try {
          const res = await navigator.permissions?.query?.({ name: name as PermissionName })
          if (res?.state === 'granted') return 'granted'
          if (res?.state === 'denied') return 'denied'
        } catch {
          // Permissions API may not support query in some Electron builds
        }
        if (hasHw === false) return 'not-detected'
        if (devices.some((d) => d.kind === (name === 'microphone' ? 'audioinput' : 'videoinput') && d.label)) {
          return 'granted'
        }
        return osStatus === 'not-determined' ? 'unavailable' : hasHw ? 'unavailable' : 'not-detected'
      }

      const [nextMic, nextCam] = await Promise.all([
        queryBrowserPerm('microphone', electronPerms?.micStatus, hasMicHw),
        queryBrowserPerm('camera', electronPerms?.camStatus, hasCamHw),
      ])
      setMicPerm(nextMic)
      setCamPerm(nextCam)
    } finally {
      if (permsTimerRef.current) clearTimeout(permsTimerRef.current)
      permsTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCheckingPerms(false)
      }, 260)
    }
  }, [])

  useEffect(() => {
    if (!open) {
      setPendingModeSwitch(null)
      setModeSwitchError(null)
      setReleaseNotesOpen(false)
      setPermHelperOpen(false)
      return
    }
    setActiveTab(performanceMode === 'normal' && initialTab === 'motion' ? 'general' : initialTab)
    setPrefs(loadStudioPreferences())
    refreshStorageInfo()
    checkMediaPermissions()
    refreshGroqConfig()
    refreshHardwareEncoder()
    window.electronAPI
      ?.getPerformanceMode?.()
      .then((info) => {
        if (!info) return
        setPerfInfo({
          mode: info.mode,
          recommendedMode: info.recommendedMode,
          specs: info.specs,
        })
        if (info.mode === 'normal' && initialTab === 'motion') {
          setActiveTab('general')
        }
      })
      .catch(() => {})
    window.electronAPI
      ?.getUpdaterStatus?.()
      .then((st) => {
        if (!st) return
        setUpdaterState({
          status: st.status,
          version: st.version,
          percent: st.percent,
          error: st.error,
          releaseNotes: st.releaseNotes,
        })
        if (st.status === 'available' && st.version) {
          setUpdateStatusText(`${APP_HANDLE} v${st.version} is available.`)
        } else if (st.status === 'downloading') {
          setUpdateStatusText(`Downloading update… ${st.percent ?? 0}%`)
        } else if (st.status === 'downloaded' && st.version) {
          setUpdateStatusText(`${APP_HANDLE} v${st.version} ready to install.`)
        } else if (st.status === 'error' && st.error) {
          setUpdateStatusText(`Update check failed: ${st.error}`)
        }
      })
      .catch(() => {})
  }, [open, initialTab, refreshStorageInfo, checkMediaPermissions, refreshGroqConfig, refreshHardwareEncoder])

  useEffect(() => {
    if (!open) return
    const offStatus = window.electronAPI?.onUpdaterStatus?.((st) => {
      setUpdaterState({
        status: st.status,
        version: st.version,
        percent: st.percent,
        error: st.error,
        releaseNotes: st.releaseNotes,
      })
      if (st.status === 'available' && st.version) {
        setUpdateStatusText(`${APP_HANDLE} v${st.version} is available.`)
      } else if (st.status === 'downloading') {
        setUpdateStatusText(`Downloading update… ${st.percent ?? 0}%`)
      } else if (st.status === 'downloaded' && st.version) {
        setUpdateStatusText(`${APP_HANDLE} v${st.version} ready to install.`)
      } else if (st.status === 'not-available') {
        setUpdateStatusText(`App is up to date (v${st.currentVersion || appInfo.appVersion}).`)
      } else if (st.status === 'error' && st.error) {
        setUpdateStatusText(`Update error: ${st.error}`)
      }
    })
    return () => {
      offStatus?.()
    }
  }, [open, appInfo.appVersion])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        if (pendingModeSwitch) {
          if (!restartingForMode) {
            setPendingModeSwitch(null)
            setModeSwitchError(null)
          }
        } else if (releaseNotesOpen) {
          setReleaseNotesOpen(false)
        } else if (permHelperOpen) {
          setPermHelperOpen(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, pendingModeSwitch, restartingForMode, releaseNotesOpen, permHelperOpen, onClose])

  if (!open) return null

  const updatePrefs = (patch: Partial<StudioPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      saveStudioPreferences(next)
      return next
    })
  }

  // General Actions
  const handleSelectTheme = async (mode: AppThemeMode) => {
    updatePrefs({ themeMode: mode })
    await window.electronAPI?.setThemeMode?.(mode)?.catch?.(() => {})
  }

  const handleToggleTaskbar = async () => {
    const next = !prefs.showInTaskbar
    updatePrefs({ showInTaskbar: next })
    await window.electronAPI?.setTaskbarVisible?.(next)?.catch?.(() => {})
  }

  const handleToggleLoginItem = async () => {
    const next = !prefs.launchAtLogin
    updatePrefs({ launchAtLogin: next })
    await window.electronAPI?.setLoginItem?.(next)?.catch?.(() => {})
  }

  const handleChangeRecordingsFolder = async () => {
    try {
      const picked = await window.electronAPI?.pickRecordingsFolder?.()
      if (picked) {
        updatePrefs({ customRecordingsDir: picked })
        await refreshStorageInfo()
      }
    } catch {
      // ignore cancelled/failed dialog
    }
  }

  const handleCheckUpdates = async () => {
    setCheckingUpdates(true)
    try {
      const res = await window.electronAPI?.checkForUpdates?.('stable')
      if (res) {
        const ver = res.currentVersion ?? appInfo.appVersion
        if (res.error) {
          setUpdateStatusText(`Update check failed: ${res.error}`)
        } else if (!res.upToDate && res.latestVersion) {
          setUpdateStatusText(`${APP_HANDLE} v${res.latestVersion} is available.`)
          setUpdaterState((prev) => ({
            ...prev,
            status: prev.status === 'downloaded' ? 'downloaded' : 'available',
            version: res.latestVersion,
          }))
        } else {
          setUpdateStatusText(
            `App is up to date (v${ver}${!res.packaged ? ' · Dev mode' : ''}).`
          )
        }
      } else {
        setUpdateStatusText(`App is up to date (v${appInfo.appVersion}).`)
      }
    } catch (err) {
      if (mountedRef.current) {
        const msg = err instanceof Error ? err.message : 'Unable to reach update server.'
        setUpdateStatusText(`Update check failed: ${msg}`)
      }
    } finally {
      if (mountedRef.current) setCheckingUpdates(false)
    }
  }

  // Active Motion Values: mirror opened Editor project when active, otherwise global defaults
  const motionAutoAdd = activeProjectMotion ? activeProjectMotion.autoAddZooms : prefs.autoAddZooms
  const motionPreset = activeProjectMotion ? activeProjectMotion.motionPreset : prefs.motionPreset

  const handleToggleAutoAddZooms = () => {
    const nextVal = !motionAutoAdd
    updatePrefs({ autoAddZooms: nextVal })
    activeProjectMotion?.onChangeMotion({ autoAddZooms: nextVal })
  }

  const handleSelectMotionPreset = (presetId: MotionPresetId) => {
    updatePrefs({ motionPreset: presetId })
    activeProjectMotion?.onChangeMotion({ motionPreset: presetId })
  }

  const handleSaveGroqSettings = async () => {
    if (!window.electronAPI?.saveGroqConfig) return
    const trimmed = groqApiKey.trim()
    try {
      const res = await window.electronAPI.saveGroqConfig({
        apiKey: trimmed,
        model: groqModel,
      })
      if (!mountedRef.current) return
      if (res?.ok) {
        setGroqApiKey(trimmed)
        setSavedGroqApiKey(trimmed)
        setGroqSaveStatus(trimmed ? 'Saved' : 'Cleared')
        window.dispatchEvent(new Event('recstudio:groq-config-updated'))
        if (groqStatusTimerRef.current) clearTimeout(groqStatusTimerRef.current)
        groqStatusTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setGroqSaveStatus(null)
        }, 1800)
      } else {
        setGroqSaveStatus(res?.error || 'Failed to save')
      }
    } catch (err) {
      if (mountedRef.current) {
        setGroqSaveStatus(err instanceof Error ? err.message : 'Failed to save API key')
      }
    }
  }

  const handleSelectGroqModel = async (nextModel: 'whisper-large-v3-turbo' | 'whisper-large-v3') => {
    setGroqModel(nextModel)
    try {
      await window.electronAPI?.saveGroqConfig?.({ model: nextModel })
      window.dispatchEvent(new Event('recstudio:groq-config-updated'))
    } catch {
      // ignore
    }
  }

  const navItems: Array<{ id: SettingsTabId; label: string; icon: typeof SlidersHorizontal }> = [
    { id: 'general', label: 'General', icon: SlidersHorizontal },
    { id: 'recording', label: 'Recording', icon: Video },
    ...(!isNormalMode ? [{ id: 'motion' as const, label: 'Motion', icon: Activity }] : []),
    { id: 'transcription', label: 'AI Transcription', icon: Sparkles },
    { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
    { id: 'account', label: 'Profile', icon: User },
  ]

  const handleConfirmPerformanceModeSwitch = async () => {
    if (!pendingModeSwitch || restartingForMode) return
    setRestartingForMode(true)
    setModeSwitchError(null)
    try {
      const res = await window.electronAPI?.setPerformanceMode?.(pendingModeSwitch, true)
      if (res && (res as { ok?: boolean }).ok === false) {
        setModeSwitchError('Could not switch Performance Mode. Please try again.')
        return
      }
      if (!mountedRef.current) return
      setPerfInfo((prev) => ({ ...prev, mode: pendingModeSwitch }))
      setPendingModeSwitch(null)
    } catch (err) {
      if (mountedRef.current) {
        setModeSwitchError(err instanceof Error ? err.message : 'Failed to switch Performance Mode.')
      }
    } finally {
      if (mountedRef.current) setRestartingForMode(false)
    }
  }

  const initials =
    prefs.profileInitials.trim().toUpperCase().slice(0, 2) ||
    deriveProfileInitials(prefs.profileName, 'RS')

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-5 animate-fade-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="settings-modal-shell w-full max-w-[860px] h-[min(610px,calc(100vh-40px))] bg-[#09090B] border border-white/[0.08] rounded-2xl shadow-[0_32px_90px_rgba(0,0,0,0.9)] overflow-hidden flex text-[#F5F5F7] relative"
      >
        {/* Top-Right Close (X) anchored to modal shell */}
        <button
          type="button"
          onClick={onClose}
          title="Close Settings (Esc)"
          className="absolute top-4 right-4 w-8 h-8 rounded-lg bg-[#131316] hover:bg-[#1E1E24] border border-white/[0.07] text-[#EBEBF5]/65 hover:text-white flex items-center justify-center transition-colors z-20"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </button>
        {/* ── Left Navigation Rail (220px) ─────────────────────────────────────────── */}
        <aside className="w-[220px] shrink-0 bg-[#09090B] border-r border-white/[0.06] flex flex-col justify-between p-4">
          <div>
            <h1 className="text-[22px] font-bold text-white tracking-[-0.025em] px-2.5 pt-1 pb-4">
              Settings
            </h1>

            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full h-9 px-3 rounded-xl flex items-center gap-2.5 text-[13px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                      active
                        ? 'bg-[#13233B] text-[#60A5FA] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]'
                        : 'text-[#EBEBF5]/65 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          {/* Bottom-Pinned Local Profile Pill */}
          <button
            type="button"
            onClick={() => setActiveTab('account')}
            className={`w-full p-2 rounded-xl border flex items-center justify-between transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              activeTab === 'account'
                ? 'bg-[#13233B] border-[#2580FF]/40 text-white'
                : 'bg-[#131316] border-white/[0.06] hover:border-white/[0.14] text-[#EBEBF5]/85'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-[#2580FF] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <span className="text-[12.5px] font-medium truncate">
                {prefs.profileName || 'Local profile'}
              </span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-[#EBEBF5]/40 shrink-0" strokeWidth={1.75} />
          </button>
        </aside>

        {/* ── Right Content Pane ───────────────────────────────────────────────────── */}
        <section className="flex-1 bg-[#09090B] relative overflow-y-auto px-8 py-7 pr-12">

          {/* ───────── GENERAL TAB ───────── */}
          {activeTab === 'general' && (
            <div className="max-w-[560px] space-y-6 pr-4 pb-6">
              <div>
                <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">General</h2>
                <p className="text-[12.5px] text-[#EBEBF5]/48 mt-1">
                  Customize {APP_HANDLE} appearance, desktop integration, storage locations, and
                  updates.
                </p>
              </div>

              {/* Appearance & Language Grouped Card */}
              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                <div className="px-4 py-4 flex items-center justify-between gap-4">
                  <div className="text-[13.5px] font-medium text-white">Appearance</div>
                  <div className="flex items-center gap-3">
                    <AppearanceCard
                      mode="light"
                      label="Light"
                      selected={prefs.themeMode === 'light'}
                      onSelect={() => handleSelectTheme('light')}
                    />
                    <AppearanceCard
                      mode="dark"
                      label="Dark"
                      selected={prefs.themeMode === 'dark'}
                      onSelect={() => handleSelectTheme('dark')}
                    />
                    <AppearanceCard
                      mode="system"
                      label="System"
                      selected={prefs.themeMode === 'system'}
                      onSelect={() => handleSelectTheme('system')}
                    />
                  </div>
                </div>
              </div>

              {/* Performance Mode Section */}
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                  Performance mode
                </div>
                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Gauge className="w-3.5 h-3.5 text-[#60A5FA] shrink-0" />
                        <span className="text-[13.5px] font-medium text-white">
                          {perfInfo.mode === 'normal'
                            ? 'Normal — Low-End PC'
                            : 'Advanced — High-End Pro'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#EBEBF5]/48 mt-1">
                        Detected: {perfInfo.specs.ramGB} GB RAM • {perfInfo.specs.cpuCores} Cores •{' '}
                        {perfInfo.specs.gpuLabel}
                      </div>
                    </div>

                    <div className="apple-segmented flex items-center gap-0.5 shrink-0">
                      {(
                        [
                          { id: 'normal', label: 'Normal' },
                          { id: 'advanced', label: 'Advanced' },
                        ] as const
                      ).map((opt) => {
                        const active = perfInfo.mode === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              if (opt.id !== perfInfo.mode) {
                                setPendingModeSwitch(opt.id)
                              }
                            }}
                            className={`px-3 py-1 rounded-[6px] text-[11.5px] font-medium transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                              active
                                ? 'apple-segmented-active'
                                : 'text-[#EBEBF5]/60 hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {perfInfo.recommendedMode === 'normal' && perfInfo.mode === 'advanced' && (
                    <div className="rounded-xl px-3 py-2 bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[11.5px] text-[#FCD34D] flex items-start gap-2 leading-snug">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FBBF24]" />
                      <span>
                        Normal Mode is recommended for this PC. Running Advanced Mode may cause
                        overheating, lag, or slow exports.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* App Behavior Section */}
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                  App behavior
                </div>
                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div className="text-[13.5px] font-medium text-white">
                      Show app in the taskbar
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Show app in the taskbar"
                      checked={prefs.showInTaskbar}
                      onToggle={handleToggleTaskbar}
                    />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13.5px] font-medium text-white">
                        Hide from taskbar while recording
                      </div>
                      <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                        Recording controls stay available in the system tray and on screen.
                      </div>
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Hide from taskbar while recording"
                      checked={prefs.hideFromTaskbarWhileRecording}
                      onToggle={() =>
                        updatePrefs({
                          hideFromTaskbarWhileRecording: !prefs.hideFromTaskbarWhileRecording,
                        })
                      }
                    />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13.5px] font-medium text-white">Launch at login</div>
                      <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                        Open automatically when you sign in to your computer.
                      </div>
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Launch at login"
                      checked={prefs.launchAtLogin}
                      onToggle={handleToggleLoginItem}
                    />
                  </div>
                </div>
              </div>

              {/* Storage Section */}
              <div className="space-y-2.5">
                <div>
                  <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                    Storage
                  </div>
                  <p className="text-[11.5px] text-[#EBEBF5]/46 mt-0.5 px-0.5">
                    Changing this location affects future recordings. Existing files stay in their
                    current folders.
                  </p>
                </div>

                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-medium text-white">
                          Recordings folder
                        </span>
                        <InfoTooltipBadge text="Destination folder where newly captured video, webcam, and event telemetry files are saved." />
                      </div>
                      <div className="text-[11px] font-mono text-[#EBEBF5]/48 mt-1 truncate">
                        {appInfo.recordingsDir}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => window.electronAPI?.openFolder?.(appInfo.recordingsDir)}
                        className="px-3 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[11.5px] font-medium text-[#EBEBF5]/90 transition-colors"
                      >
                        Open folder
                      </button>
                      <button
                        type="button"
                        onClick={handleChangeRecordingsFolder}
                        className="px-3 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[11.5px] font-medium text-white transition-colors"
                      >
                        Change folder
                      </button>
                    </div>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-medium text-white">
                          Projects folder
                        </span>
                        <InfoTooltipBadge text="Contains rendered MP4 exports and companion project state files." />
                      </div>
                      <div className="text-[11px] font-mono text-[#EBEBF5]/48 mt-1 truncate">
                        {appInfo.projectsDir}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.electronAPI?.openFolder?.(appInfo.projectsDir)}
                      className="px-3 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[11.5px] font-medium text-[#EBEBF5]/90 transition-colors shrink-0"
                    >
                      Open folder
                    </button>
                  </div>
                </div>
              </div>

              {/* Updates Section */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 px-0.5">
                  <span className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45">
                    Updates
                  </span>
                  <InfoTooltipBadge
                    text={`${APP_HANDLE} keeps builds verified locally with optional background checks and release channel control.`}
                  />
                </div>

                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-medium text-white">
                        Installed version{' '}
                        <span className="font-mono text-[#EBEBF5]/70 ml-1">
                          v{appInfo.appVersion}
                        </span>
                      </div>
                      <div
                        className={`flex items-center gap-1.5 text-[11.5px] mt-0.5 ${
                          updaterState.status === 'error'
                            ? 'text-[#FF453A]'
                            : updaterState.status === 'available' || updaterState.status === 'downloading'
                            ? 'text-[#60A5FA]'
                            : 'text-[#30D158]'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{updateStatusText}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 max-w-[260px]">
                      {updaterState.status === 'available' && (
                        <button
                          type="button"
                          onClick={() => window.electronAPI?.downloadUpdate?.()}
                          className="px-2.5 py-1.5 rounded-lg bg-[#2580FF] hover:bg-[#3A8EFF] text-[11px] font-semibold text-white transition-colors"
                        >
                          Download
                        </button>
                      )}
                      {updaterState.status === 'downloaded' && (
                        <button
                          type="button"
                          onClick={() => window.electronAPI?.installUpdate?.()}
                          className="px-2.5 py-1.5 rounded-lg bg-[#30D158] hover:bg-[#34D85E] text-[11px] font-semibold text-[#051B0B] transition-colors"
                        >
                          Restart &amp; Update
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleCheckUpdates}
                        disabled={checkingUpdates || updaterState.status === 'downloading'}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] disabled:opacity-60 border border-white/[0.08] text-[11px] font-medium text-white flex items-center gap-1.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
                        />
                        <span>{checkingUpdates ? 'Checking…' : 'Check for Updates'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setReleaseNotesOpen(true)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[11px] font-medium text-[#60A5FA] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                      >
                        Release notes
                      </button>
                    </div>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13.5px] font-medium text-white">
                        Automatically download updates
                      </div>
                      <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                        Download new updates in the background. You choose when to restart.
                      </div>
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Automatically download updates"
                      checked={prefs.autoDownloadUpdates}
                      onToggle={() =>
                        updatePrefs({ autoDownloadUpdates: !prefs.autoDownloadUpdates })
                      }
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ───────── RECORDING TAB ───────── */}
          {activeTab === 'recording' && (
            <div className="max-w-[560px] space-y-6 pr-4 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">
                    Recording
                  </h2>
                  <InfoTooltipBadge
                    text={`Manage device capture permissions, control visibility during capture, and ${APP_HANDLE} recorder defaults.`}
                  />
                </div>
              </div>

              {/* Permissions Section */}
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[14px] font-semibold text-white">Permissions</div>
                    <div className="text-[12px] text-[#EBEBF5]/52 mt-0.5">
                      Manage access to your screen, microphone and camera.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={checkMediaPermissions}
                    disabled={checkingPerms}
                    className="px-3 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] disabled:opacity-60 border border-white/[0.08] text-[11.5px] font-medium text-white flex items-center gap-1.5 shrink-0 transition-colors"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingPerms ? 'animate-spin' : ''}`} />
                    <span>{checkingPerms ? 'Checking…' : 'Check again'}</span>
                  </button>
                </div>

                <p className="text-[11.5px] text-[#EBEBF5]/45 leading-relaxed">
                  Choose what to capture when you start a recording. Device access is managed by
                  your operating system.
                </p>

                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-white/[0.05] flex items-center justify-center text-[#EBEBF5]/75">
                        <Mic className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-medium text-white">Microphone</span>
                        <InfoTooltipBadge text="Required for capturing voiceover audio and generating Audio Captions." />
                      </div>
                    </div>
                    <PermissionBadge status={micPerm} />
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-white/[0.05] flex items-center justify-center text-[#EBEBF5]/75">
                        <Camera className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13.5px] font-medium text-white">Camera</span>
                        <InfoTooltipBadge
                          text={
                            isNormalMode
                              ? 'Required for picture-in-picture webcam bubble overlays.'
                              : 'Required for picture-in-picture webcam bubble overlays and Mobile Studio layouts.'
                          }
                        />
                      </div>
                    </div>
                    <PermissionBadge status={camPerm} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPermHelperOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[12px] font-medium text-white flex items-center gap-2 transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#60A5FA]" />
                  <span>Review permission setup</span>
                </button>
              </div>

              {/* Hide Recording Controls Card */}
              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl px-4 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13.5px] font-medium text-white">
                    Hide recording controls from captured video
                  </div>
                  <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5 leading-relaxed">
                    While recording, the controls stay visible on your desktop and are hidden from
                    the video. They may also disappear from screen sharing and remote desktop apps.
                  </div>
                </div>
                <AppleBlueSwitch
                  ariaLabel="Hide recording controls from captured video"
                  checked={prefs.hideRecordingControls}
                  onToggle={() =>
                    updatePrefs({ hideRecordingControls: !prefs.hideRecordingControls })
                  }
                />
              </div>

              {/* Capture Engine & Defaults Card */}
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                  Capture defaults
                </div>
                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13.5px] font-medium text-white">Default Countdown</div>
                      <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                        Applied automatically to the Floating Dock timer.
                      </div>
                    </div>
                    <div className="apple-segmented flex items-center gap-0.5">
                      {([0, 3, 5] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => updatePrefs({ defaultCountdown: sec })}
                          className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono transition-all ${
                            prefs.defaultCountdown === sec
                              ? 'apple-segmented-active'
                              : 'text-[#EBEBF5]/55 hover:text-white'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-[13.5px] font-medium text-white">
                          Cursor-Free Capture (FFmpeg)
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                            prefs.preferFfmpegCapture
                              ? 'bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30'
                              : 'bg-white/[0.06] text-[#EBEBF5]/50'
                          }`}
                        >
                          -draw_mouse 0
                        </span>
                      </div>
                      <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                        Excludes native OS cursor from raw capture to eliminate double cursors.
                      </div>
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Cursor-Free Capture (FFmpeg)"
                      checked={prefs.preferFfmpegCapture}
                      onToggle={() =>
                        updatePrefs({ preferFfmpegCapture: !prefs.preferFfmpegCapture })
                      }
                    />
                  </div>

                  {!isNormalMode && (
                    <>
                      <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13.5px] font-medium text-white">
                              Hardware Acceleration (GPU)
                            </span>
                            <span
                              className={`text-[10.5px] font-mono px-2 py-0.5 rounded-full border ${
                                hwEncoder.loading
                                  ? 'bg-white/[0.06] text-[#EBEBF5]/55 border-white/[0.08]'
                                  : hwEncoder.available
                                  ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/30'
                                  : 'bg-white/[0.06] text-[#EBEBF5]/55 border-white/[0.08]'
                              }`}
                            >
                              {hwEncoder.loading
                                ? 'Detecting…'
                                : hwEncoder.available
                                ? `Detected: ${hwEncoder.label}`
                                : 'CPU Only (x264)'}
                            </span>
                          </div>
                          <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                            Use your graphics card for smoother recording and faster exports.
                          </div>
                        </div>
                        <AppleBlueSwitch
                          ariaLabel="Hardware Acceleration (GPU)"
                          checked={hwEncoder.available && prefs.hardwareAcceleration}
                          disabled={!hwEncoder.available}
                          onToggle={() => {
                            const next = !prefs.hardwareAcceleration
                            updatePrefs({
                              hardwareAcceleration: next,
                              defaultGpuExport: next,
                            })
                          }}
                        />
                      </div>

                      <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-[13.5px] font-medium text-white">
                            Capture Frame Rate
                          </div>
                          <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                            FFmpeg grabber frame rate (30 FPS or 60 FPS).
                          </div>
                        </div>
                        <div className="apple-segmented flex items-center gap-0.5">
                          {([30, 60] as const).map((fps) => (
                            <button
                              key={fps}
                              type="button"
                              onClick={() => updatePrefs({ captureFps: fps })}
                              className={`px-2.5 py-1 rounded-[6px] text-[11px] font-mono transition-all ${
                                prefs.captureFps === fps
                                  ? 'apple-segmented-active'
                                  : 'text-[#EBEBF5]/55 hover:text-white'
                              }`}
                            >
                              {fps} FPS
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ───────── MOTION TAB ───────── */}
          {activeTab === 'motion' && !isNormalMode && (
            <div className="max-w-[540px] space-y-5 pr-4 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">
                    Motion
                  </h2>
                  <InfoTooltipBadge text="Motion presets configure click zoom timing, easing curves, cursor size, hover dampening, and click bounce together." />
                </div>
                <p className="text-[12.5px] text-[#EBEBF5]/50 mt-1 leading-relaxed">
                  Changes affect this project and are remembered for new projects. Saved projects keep
                  their own settings.
                </p>
              </div>

              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] font-medium text-white">
                      Automatically add zooms
                    </div>
                    <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                      Add zooms on new recordings. Turning this off won&apos;t remove existing zooms.
                    </div>
                  </div>
                  <AppleBlueSwitch
                    ariaLabel="Automatically add zooms"
                    checked={motionAutoAdd}
                    onToggle={handleToggleAutoAddZooms}
                  />
                </div>
              </div>

              <p className="text-[11.5px] text-[#EBEBF5]/42 leading-relaxed px-0.5">
                Applying a preset replaces zoom timing, cursor size, smoothing and click bounce.
                Preview each movement below.
              </p>

              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                  Presets
                </div>

                {(['focused', 'cinematic'] as MotionPresetId[]).map((presetId) => {
                  const cfg = MOTION_PRESET_CONFIGS[presetId]
                  const selected = motionPreset === presetId
                  return (
                    <div
                      key={presetId}
                      role="radio"
                      aria-checked={selected}
                      tabIndex={0}
                      onClick={() => handleSelectMotionPreset(presetId)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          handleSelectMotionPreset(presetId)
                        }
                      }}
                      className={`bg-[#131316] border rounded-2xl p-4 cursor-pointer transition-all flex items-center justify-between gap-4 ${
                        selected
                          ? 'border-[#2580FF] ring-1 ring-[#2580FF]/40 bg-[#131A26]'
                          : 'border-white/[0.07] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'bg-[#2580FF] border-[#2580FF]'
                              : 'bg-transparent border-white/25'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-semibold text-white">{cfg.name}</div>
                          <div className="text-[11.5px] text-[#EBEBF5]/52 mt-0.5 leading-snug">
                            {cfg.description}
                          </div>
                        </div>
                      </div>

                      <PresetMiniPreview preset={presetId} />
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* ───────── AI TRANSCRIPTION (GROQ) TAB ───────── */}
          {activeTab === 'transcription' && (
            <div className="max-w-[560px] space-y-6 pr-4 pb-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">
                      AI Transcription (Groq)
                    </h2>
                    {savedGroqApiKey ? (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#30D158]" />
                        Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-white/[0.06] text-[#EBEBF5]/55 border border-white/[0.08]">
                        Not set
                      </span>
                    )}
                  </div>
                  <p className="text-[12.5px] text-[#EBEBF5]/50 mt-1 leading-relaxed">
                    Configure your Groq Whisper API key once to enable synced captions and fast
                    transcription for recordings and pre-made videos.
                  </p>
                </div>
              </div>

              {/* Groq API Key Card */}
              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#22D3EE]" />
                    <span className="text-[13.5px] font-medium text-white">Groq API Key</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      window.electronAPI?.openExternalUrl?.('https://console.groq.com/keys')
                    }
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#60A5FA] hover:text-[#93C5FD] transition-colors"
                  >
                    <span>Get key at console.groq.com/keys</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <input
                      type={showGroqKey ? 'text' : 'password'}
                      value={groqApiKey}
                      onChange={(e) => setGroqApiKey(e.target.value)}
                      placeholder="gsk_..."
                      spellCheck={false}
                      autoComplete="off"
                      className="w-full bg-[#09090B] border border-white/[0.1] rounded-xl pl-3 pr-9 py-2 text-[12.5px] font-mono text-white placeholder:text-[#EBEBF5]/35 focus:outline-none focus:border-[#2580FF]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGroqKey((v) => !v)}
                      title={showGroqKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#EBEBF5]/45 hover:text-white p-0.5"
                    >
                      {showGroqKey ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveGroqSettings}
                    className="px-4 py-2 rounded-xl bg-[#2580FF] hover:bg-[#3A8EFF] text-white text-[12.5px] font-semibold shrink-0 transition-colors"
                  >
                    Save
                  </button>
                </div>

                {groqSaveStatus && (
                  <div className="flex items-center">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${
                        groqSaveStatus === 'Saved'
                          ? 'bg-[#30D158]/15 text-[#30D158] border-[#30D158]/30'
                          : 'bg-[#FF453A]/15 text-[#FF453A] border-[#FF453A]/30'
                      }`}
                    >
                      {groqSaveStatus}
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-[#EBEBF5]/45">
                  Stored locally in your {APP_HANDLE} settings file and never shared anywhere except
                  official Groq Whisper API requests.
                </p>
              </div>

              {/* Default Whisper Model Selector */}
              <div className="space-y-2.5">
                <div className="text-[12px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45 px-0.5">
                  Default Whisper Model
                </div>
                <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                  {(
                    [
                      {
                        id: 'whisper-large-v3-turbo',
                        title: 'Whisper Large v3 Turbo (Fast)',
                        desc: 'Ultra-low latency transcription ideal for quick captions and long videos.',
                      },
                      {
                        id: 'whisper-large-v3',
                        title: 'Whisper Large v3 (Best Accuracy)',
                        desc: 'Highest accuracy for multilingual speech, Roman Urdu, Urdu, Hindi, and accents.',
                      },
                    ] as const
                  ).map((item) => {
                    const selected = groqModel === item.id
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectGroqModel(item.id)}
                        className="w-full px-4 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors"
                      >
                        <div>
                          <div className="text-[13.5px] font-medium text-white flex items-center gap-2">
                            <span>{item.title}</span>
                          </div>
                          <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">{item.desc}</div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-[#2580FF] bg-[#2580FF]/20'
                              : 'border-white/20 bg-transparent'
                          }`}
                        >
                          {selected && <span className="w-2 h-2 rounded-full bg-[#2580FF]" />}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ───────── SHORTCUTS TAB ───────── */}
          {activeTab === 'shortcuts' && (
            <div className="max-w-[540px] space-y-5 pr-4 pb-6">
              <div>
                <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">
                  Shortcuts
                </h2>
                <p className="text-[12.5px] text-[#EBEBF5]/50 mt-1">
                  Global capture hotkeys and Studio Editor keyboard shortcuts.
                </p>
              </div>

              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                {[
                  { keys: 'Ctrl + Shift + R', label: 'Start / Stop Recording', sub: 'Global desktop hotkey' },
                  ...(!isNormalMode
                    ? [
                        {
                          keys: 'Ctrl + D',
                          label: 'Live Screen Annotation',
                          sub: 'Toggle transparent drawing toolkit while recording',
                        },
                        {
                          keys: 'Alt + C',
                          label: 'Toggle Full-Screen Camera',
                          sub: 'Switch smoothly between corner webcam and full camera',
                        },
                      ]
                    : []),
                  { keys: 'M', label: 'Drop Highlight Marker', sub: 'Bookmark an important moment during capture' },
                  { keys: 'Ctrl + K', label: 'Command Palette', sub: 'Quick actions in Library & Studio Editor' },
                  { keys: 'Space', label: 'Play / Pause Canvas', sub: 'Toggle Studio timeline playback' },
                  { keys: 'S', label: 'Split Clip', sub: 'Split track at current playhead position' },
                  { keys: 'Ctrl + Z', label: 'Undo', sub: 'Step backward through editor history' },
                  { keys: 'Ctrl + Y', label: 'Redo', sub: 'Re-apply undone edit (Ctrl+Shift+Z also works)' },
                  {
                    keys: 'Shift + Drag',
                    label: 'Select Timeline Range',
                    sub: isNormalMode ? 'Mark region to trim or cut' : 'Mark region for speed ramp or cut',
                  },
                ].map((item) => (
                  <div
                    key={item.keys}
                    className="px-4 py-2.5 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-white">{item.label}</div>
                      <div className="text-[11px] text-[#EBEBF5]/45">{item.sub}</div>
                    </div>
                    <kbd className="font-mono text-[11px] px-2 py-1 rounded-lg bg-[#09090B] border border-white/[0.1] text-[#EBEBF5]/90 shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ───────── ACCOUNT TAB (LOCAL PROFILE) ───────── */}
          {activeTab === 'account' && (
            <div className="max-w-[540px] space-y-5 pr-4 pb-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-[19px] font-semibold text-white tracking-[-0.02em]">
                    Local Profile
                  </h2>
                  <p className="text-[12.5px] text-[#EBEBF5]/50 mt-1">
                    Stored 100% locally on your machine—no login, cloud sync, or account required.
                  </p>
                </div>
                <div className="w-11 h-11 rounded-full bg-[#2580FF] text-white text-[15px] font-bold flex items-center justify-center shrink-0 shadow-[0_4px_16px_rgba(37,128,255,0.4)]">
                  {initials}
                </div>
              </div>

              <div className="bg-[#131316] border border-white/[0.06] rounded-2xl divide-y divide-white/[0.06]">
                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] font-medium text-white">Creator Display Name</div>
                    <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                      Shown in the Settings profile badge.
                    </div>
                  </div>
                  <input
                    type="text"
                    value={prefs.profileName}
                    maxLength={40}
                    onChange={(e) => {
                      const nextName = e.target.value
                      const prevAuto = deriveProfileInitials(prefs.profileName, 'RS')
                      const curInit = prefs.profileInitials.trim().toUpperCase()
                      const shouldAutoDerive =
                        !curInit || curInit === 'RS' || curInit === 'LP' || curInit === 'YS' || curInit === prevAuto
                      updatePrefs({
                        profileName: nextName,
                        ...(shouldAutoDerive
                          ? { profileInitials: deriveProfileInitials(nextName, 'RS') }
                          : {}),
                      })
                    }}
                    placeholder="Local profile"
                    className="w-48 bg-[#09090B] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-[12.5px] text-white focus:outline-none focus:border-[#2580FF]"
                  />
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] font-medium text-white">Avatar Initials</div>
                    <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                      1–2 letters displayed in the circular blue badge.
                    </div>
                  </div>
                  <input
                    type="text"
                    value={prefs.profileInitials}
                    maxLength={2}
                    onChange={(e) =>
                      updatePrefs({ profileInitials: e.target.value.toUpperCase().slice(0, 2) })
                    }
                    placeholder="RS"
                    className="w-20 text-center font-mono font-semibold uppercase bg-[#09090B] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-[12.5px] text-white focus:outline-none focus:border-[#2580FF]"
                  />
                </div>

                <div className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13.5px] font-medium text-white">Default Creator @Handle</div>
                    <div className="text-[11.5px] text-[#EBEBF5]/48 mt-0.5">
                      Used as default watermark &amp; Mobile template handle tag for new projects.
                    </div>
                  </div>
                  <input
                    type="text"
                    value={prefs.defaultHandle}
                    maxLength={32}
                    onChange={(e) => updatePrefs({ defaultHandle: e.target.value })}
                    placeholder={APP_HANDLE}
                    className="w-48 font-mono bg-[#09090B] border border-white/[0.1] rounded-lg px-2.5 py-1.5 text-[12.5px] text-white focus:outline-none focus:border-[#2580FF]"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        {/* ── Nested Helper Modals (Permissions Setup, Release Notes, Change Version) ── */}
        {permHelperOpen && (
          <div
            onClick={() => setPermHelperOpen(false)}
            className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#131316] border border-white/[0.1] rounded-2xl p-5 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#60A5FA]" />
                  <h3 className="text-[14px] font-semibold text-white">Permission Setup Guide</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPermHelperOpen(false)}
                  className="text-[#EBEBF5]/55 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[12px] text-[#EBEBF5]/60 leading-relaxed">
                If your Microphone or Camera shows <strong>Denied</strong> or{' '}
                <strong>Unavailable</strong>, enable desktop app access in Windows Privacy Settings
                and click <strong>Re-check</strong>.
              </p>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => window.electronAPI?.openSystemPrivacy?.('microphone')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C1C22] hover:bg-[#25252E] border border-white/[0.08] flex items-center justify-between text-[12.5px] font-medium text-white"
                >
                  <span className="flex items-center gap-2">
                    <Mic className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Open Microphone Privacy Settings
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#EBEBF5]/45" />
                </button>
                <button
                  type="button"
                  onClick={() => window.electronAPI?.openSystemPrivacy?.('camera')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#1C1C22] hover:bg-[#25252E] border border-white/[0.08] flex items-center justify-between text-[12.5px] font-medium text-white"
                >
                  <span className="flex items-center gap-2">
                    <Camera className="w-3.5 h-3.5 text-[#60A5FA]" />
                    Open Camera Privacy Settings
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#EBEBF5]/45" />
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={checkMediaPermissions}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2580FF] hover:bg-[#3A8EFF] text-[12px] font-medium text-white"
                >
                  Re-check Permissions
                </button>
              </div>
            </div>
          </div>
        )}

        {pendingModeSwitch && (
          <div
            onClick={() => !restartingForMode && setPendingModeSwitch(null)}
            className="absolute inset-0 z-30 bg-black/75 flex items-center justify-center p-6 animate-fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#131316] border border-white/[0.1] rounded-2xl p-5 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#60A5FA]" />
                <h3 className="text-[14.5px] font-semibold text-white">
                  Switch to {pendingModeSwitch === 'advanced' ? 'Advanced' : 'Normal'} Mode?
                </h3>
              </div>
              <p className="text-[12.5px] text-[#EBEBF5]/75 leading-relaxed">
                Switching to {pendingModeSwitch === 'advanced' ? 'Advanced' : 'Normal'} Mode will
                restart {appInfo.appName} to cleanly apply performance settings.
              </p>
              {pendingModeSwitch === 'advanced' && perfInfo.recommendedMode === 'normal' && (
                <div className="rounded-xl px-3 py-2 bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[11.5px] text-[#FCD34D] flex items-start gap-2 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FBBF24]" />
                  <span>
                    Warning: Choosing Advanced Mode on a low-end PC may cause overheating, lag, or
                    slow exports.
                  </span>
                </div>
              )}
              {modeSwitchError && (
                <div className="rounded-xl px-3 py-2 bg-red-500/10 border border-red-500/25 text-[11.5px] text-red-300">
                  {modeSwitchError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={restartingForMode}
                  onClick={() => {
                    setPendingModeSwitch(null)
                    setModeSwitchError(null)
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1D1D22] hover:bg-[#27272E] border border-white/[0.08] text-[12px] font-medium text-[#EBEBF5]/85 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={restartingForMode}
                  onClick={handleConfirmPerformanceModeSwitch}
                  className="px-4 py-1.5 rounded-lg bg-[#2580FF] hover:bg-[#3A8EFF] disabled:opacity-60 text-[12px] font-semibold text-white transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  {restartingForMode ? 'Restarting…' : 'Save & Restart'}
                </button>
              </div>
            </div>
          </div>
        )}

        {releaseNotesOpen && (
          <div
            onClick={() => setReleaseNotesOpen(false)}
            className="absolute inset-0 z-20 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#131316] border border-white/[0.1] rounded-2xl p-5 space-y-3.5 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#60A5FA]" />
                  <h3 className="text-[14px] font-semibold text-white">
                    {APP_HANDLE} v{updaterState.version || appInfo.appVersion} Release Notes
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReleaseNotesOpen(false)}
                  className="text-[#EBEBF5]/55 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {updaterState.releaseNotes?.trim() ? (
                <div className="max-h-60 overflow-y-auto text-[12px] text-[#EBEBF5]/75 whitespace-pre-wrap leading-relaxed pr-1">
                  {updaterState.releaseNotes.replace(/<[^>]+>/g, '').trim()}
                </div>
              ) : (
                <ul className="space-y-2 text-[12px] text-[#EBEBF5]/75 list-disc pl-4 leading-relaxed">
                  <li>
                    <strong>Cursor-Free Windows Capture:</strong> Native FFmpeg{' '}
                    <code>-draw_mouse 0</code> eliminates double-cursor artifacts cleanly.
                  </li>
                  <li>
                    <strong>AI Captions &amp; Clean MP4 Export:</strong> Groq Whisper transcription
                    and hardware-accelerated MP4 exports with accurate A/V sync.
                  </li>
                  {!isNormalMode && (
                    <>
                      <li>
                        <strong>Motion Presets:</strong> Switch between{' '}
                        <em>Focused</em> and <em>Cinematic</em> motion curves seamlessly.
                      </li>
                      <li>
                        <strong>Mobile 9:16 Studio:</strong> Default <em>Clean Studio</em> blurred-backdrop
                        dynamic expanding card + 5 viral templates &amp; Whisper/Speech captions.
                      </li>
                      <li>
                        <strong>Live Screen Annotations:</strong> Transparent <code>Ctrl+D</code> drawing
                        toolkit recorded as editable timeline pills.
                      </li>
                    </>
                  )}
                </ul>
              )}
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => setReleaseNotesOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2580FF] hover:bg-[#3A8EFF] text-[12px] font-medium text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
