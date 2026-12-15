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
  Monitor,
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
  AppAccentColor,
  AppThemeMode,
  STUDIO_ACCENT_PRESETS,
  StudioPreferences,
  applyDocumentAccent,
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
      className={`toggle ${disabled ? 'opacity-45 cursor-not-allowed' : ''}`}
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
        className="w-3.5 h-3.5 text-[#8E929B]/70 hover:text-white cursor-help transition-colors"
        strokeWidth={1.6}
      />
      {hover && (
        <div className="mac-menu absolute left-0 top-full mt-1.5 w-60 p-2 text-[11.5px] text-[#F4F4F6] z-30 pointer-events-none leading-relaxed">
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
        className="w-full h-full flex flex-col p-1.5 gap-1"
        style={{ backgroundColor: isLight ? '#F4F4F2' : '#08090B' }}
      >
        {/* Top floating capsule mini bar */}
        <div
          className="h-2 rounded-[3px] px-1 flex items-center justify-between"
          style={{
            backgroundColor: isLight ? '#FFFFFF' : '#111215',
            border: isLight
              ? '1px solid rgba(17, 18, 21, 0.08)'
              : '1px solid rgba(255, 255, 255, 0.08)',
          }}
        >
          <span
            className="w-1 h-1 rounded-full"
            style={{
              backgroundColor: 'var(--accent)',
            }}
          />
          <span
            className="w-3 h-0.5 rounded-full"
            style={{
              backgroundColor: isLight ? 'rgba(17, 18, 21, 0.25)' : 'rgba(255, 255, 255, 0.22)',
            }}
          />
        </div>
        <div className="flex-1 flex gap-1 min-h-0">
          <div
            className="w-3.5 rounded-[3px] p-0.5 space-y-0.5"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#111215',
              border: isLight
                ? '1px solid rgba(17, 18, 21, 0.08)'
                : '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div
              className="h-0.5 w-full rounded-full"
              style={{ backgroundColor: isLight ? '#18181B' : '#E4E4E7' }}
            />
            <div
              className="h-0.5 w-2/3 rounded-full"
              style={{
                backgroundColor: isLight
                  ? 'rgba(17, 18, 21, 0.18)'
                  : 'rgba(255, 255, 255, 0.18)',
              }}
            />
          </div>
          <div
            className="flex-1 rounded-[3px] p-1 flex flex-col justify-between"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#111215',
              border: isLight
                ? '1px solid rgba(17, 18, 21, 0.08)'
                : '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            <div
              className="h-1 w-4/5 rounded-full"
              style={{ backgroundColor: isLight ? '#D4D4D8' : '#1F2229' }}
            />
            <div
              className="h-2 w-full rounded-[2px]"
              style={{
                backgroundColor: 'var(--accent-soft)',
                border: '1px solid var(--accent-border)',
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
      className="flex flex-col items-center gap-1 group focus:outline-none"
    >
      <div
        className={`theme-preview-locked w-[76px] h-[48px] rounded-[8px] overflow-hidden relative border transition-all duration-150 group-hover:scale-[1.03] group-active:scale-[0.97] ${
          selected
            ? 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
            : 'border-white/[0.10] group-hover:border-white/30'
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
          <div
            className="animate-check-spring absolute bottom-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center shadow"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Check className="w-2.5 h-2.5" strokeWidth={3} />
          </div>
        )}
      </div>
      <span
        className={`text-[11px] font-medium transition-colors ${
          selected ? 'text-white' : 'text-[#8E929B] group-hover:text-white'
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
    <div className="w-[78px] h-[50px] rounded-[8px] bg-[#0C0D10] border border-white/[0.08] overflow-hidden relative shrink-0 select-none">
      <div
        className={`w-full h-full origin-center relative ${
          isFocused ? 'motion-focused-stage' : 'motion-cinematic-stage'
        }`}
      >
        <div className="h-2.5 px-1.5 flex items-center gap-0.5 bg-white/[0.04] border-b border-white/[0.06]">
          <span
            className="w-1 h-1 rounded-full transition-colors duration-200"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          <span className="w-1 h-1 rounded-full bg-white/20" />
        </div>
        <div className="p-1.5 space-y-1">
          <div className="h-1.5 w-8 rounded-full bg-white/12" />
          <div className="flex items-center justify-between pt-0.5">
            <div className="h-2 w-6 rounded-[2px] bg-white/[0.07]" />
            <div
              className="w-5 h-2.5 rounded-[3px] border relative flex items-center justify-center transition-colors duration-200"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-border)',
              }}
            >
              <span
                className={`absolute inset-0 rounded-[3px] border pointer-events-none ${
                  isFocused ? 'motion-focused-ring' : 'motion-cinematic-ring'
                }`}
                style={{
                  borderColor: 'var(--accent)',
                  boxShadow: '0 0 8px var(--accent-glow)',
                }}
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
          fill="#FFFFFF"
          stroke="#090A0C"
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
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-[6px] bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
        Granted
      </span>
    )
  }
  if (status === 'denied') {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-[6px] bg-[#FF3B4E]/15 text-[#FF3B4E] border border-[#FF3B4E]/30">
        <span className="w-1.5 h-1.5 rounded-full bg-[#FF3B4E]" />
        Denied
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2.5 py-0.5 rounded-[6px] bg-white/[0.06] text-[#8B8E98] border border-white/[0.08]">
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
  const prefsRef = useRef<StudioPreferences>(prefs)
  prefsRef.current = prefs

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
  const isMacPlatform = window.electronAPI?.platform === 'darwin'
  const [micPerm, setMicPerm] = useState<PermissionState>('unavailable')
  const [camPerm, setCamPerm] = useState<PermissionState>('unavailable')
  const [screenPerm, setScreenPerm] = useState<PermissionState>('unavailable')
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
      if (electronPerms?.screenStatus === 'granted') {
        setScreenPerm('granted')
      } else if (
        electronPerms?.screenStatus === 'denied' ||
        electronPerms?.screenStatus === 'restricted'
      ) {
        setScreenPerm('denied')
      } else {
        setScreenPerm('unavailable')
      }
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
    const next = { ...prefsRef.current, ...patch }
    prefsRef.current = next
    setPrefs(next)
    saveStudioPreferences(next)
  }

  // General Actions
  const handleSelectTheme = async (mode: AppThemeMode) => {
    updatePrefs({ themeMode: mode })
    await window.electronAPI?.setThemeMode?.(mode)?.catch?.(() => {})
  }

  const handleSelectAccent = (accent: AppAccentColor) => {
    applyDocumentAccent(accent)
    updatePrefs({ accentColor: accent })
    void window.electronAPI?.setAccentColor?.(accent)?.catch?.(() => {})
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
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-5 animate-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bento-island settings-modal-shell w-full max-w-[830px] h-[min(596px,calc(100vh-44px))] bg-[#131419] border border-white/[0.10] rounded-[14px] shadow-[0_28px_80px_rgba(0,0,0,0.78)] overflow-hidden flex text-[#F4F4F6] relative animate-modal-enter"
      >
        {/* Top-Right Close (X) anchored to modal shell */}
        <button
          type="button"
          onClick={onClose}
          title="Close Settings (Esc)"
          className="mac-toolbar-btn absolute top-3 right-3 z-20"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        {/* ── Left Category Rail (208px) ───────────────────────────────────────── */}
        <aside className="w-[208px] shrink-0 flex flex-col justify-between p-3 bg-[#0E1015] border-r border-white/[0.07]">
          <div>
            <div className="flex items-center gap-2 px-2.5 pt-1 pb-3">
              <span className="w-2 h-2 rounded-full brand-accent-dot shrink-0" />
              <h1 className="text-[14px] font-semibold text-white tracking-tight">
                Settings
              </h1>
            </div>

            <nav className="space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setActiveTab(item.id)}
                    className={`relative w-full h-[30px] px-2.5 rounded-[8px] flex items-center gap-2 text-[13px] font-medium transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      active
                        ? 'mac-sidebar-active bg-[var(--accent-soft)] text-white'
                        : 'text-[#8B8E98] hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)]" />
                    )}
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                        active ? 'text-[var(--accent-light)]' : 'text-[#8E929B]'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                )
              })}
            </nav>
          </div>

          {/* Bottom-Pinned Local Profile Row */}
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setActiveTab('account')}
            className={`relative w-full px-2.5 py-2 rounded-[10px] border flex items-center justify-between transition-all duration-150 active:scale-[0.98] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
              activeTab === 'account'
                ? 'mac-sidebar-active bg-[var(--accent-soft)] border-[var(--accent-border)] text-white'
                : 'bg-[#171920] border-white/[0.08] hover:bg-[#242731] text-[#F4F4F6]/90'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="w-6 h-6 rounded-full text-[10px] font-bold flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
              >
                {initials}
              </div>
              <span className="text-[12.5px] font-medium truncate">
                {prefs.profileName || 'Local profile'}
              </span>
            </div>
            <ChevronRight
              className={`w-3.5 h-3.5 shrink-0 ${
                activeTab === 'account' ? 'text-[var(--accent-light)]' : 'text-[#8E929B]'
              }`}
              strokeWidth={1.75}
            />
          </button>
        </aside>

        {/* ── Right Content Pane ───────────────────────────────────────────────────── */}
        <section className="flex-1 bg-[#131419] relative overflow-y-auto px-6 py-5 pr-10">
          <div key={activeTab} className="animate-tab-enter">

          {/* ───────── GENERAL TAB ───────── */}
          {activeTab === 'general' && (
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div>
                <h2 className="text-[16px] font-semibold text-white tracking-tight">General</h2>
                <p className="text-[12px] text-[#8B8E98] mt-0.5">
                  Customize {APP_HANDLE} appearance, desktop integration, storage locations, and
                  updates.
                </p>
              </div>

              {/* Appearance & Studio Accent Card */}
              <div className="studio-card divide-y divide-white/[0.07]">
                <div className="px-3.5 py-3 flex items-center justify-between gap-4">
                  <div className="text-[13px] font-medium text-white">Appearance</div>
                  <div className="flex items-center gap-2.5">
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

                {/* 6-Color Studio Accent Picker */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-white">Accent Color</div>
                    <div className="text-[11px] text-[#8B8E98] mt-0.5">
                      {STUDIO_ACCENT_PRESETS.find((a) => a.id === prefs.accentColor)?.label ??
                        'Electric Blue'}{' '}
                      studio highlight across CTAs, sliders &amp; tabs
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0" role="radiogroup" aria-label="Accent Color">
                    {STUDIO_ACCENT_PRESETS.map((preset) => {
                      const active = prefs.accentColor === preset.id
                      const darkCheck = preset.id === 'amber'
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          aria-label={preset.label}
                          title={`${preset.label} (${preset.hex})`}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            handleSelectAccent(preset.id)
                          }}
                          style={{ backgroundColor: preset.hex }}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition-all duration-150 hover:scale-110 active:scale-95 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active
                              ? 'accent-swatch-active scale-105 shadow-md'
                              : 'opacity-85 hover:opacity-100 ring-1 ring-black/15 dark:ring-white/20'
                          }`}
                        >
                          {active && (
                            <Check
                              className={`w-3 h-3 animate-check-spring ${
                                darkCheck ? 'keep-ink-text text-[#090A0C]' : 'keep-white-text text-white'
                              }`}
                              strokeWidth={3}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>

              {/* Performance Mode Section */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
                  Performance Mode
                </div>
                <div className="studio-card px-3.5 py-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Gauge className="w-3.5 h-3.5 text-[#D4D4D8] shrink-0" />
                        <span className="text-[13px] font-medium text-white">
                          {perfInfo.mode === 'normal'
                            ? 'Normal — Low-End PC'
                            : 'Advanced — High-End Pro'}
                        </span>
                        {perfInfo.mode === perfInfo.recommendedMode && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30">
                            Recommended
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        <span className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded-[5px] bg-white/[0.05] border border-white/[0.08] text-[#8B8E98]">
                          {perfInfo.specs.ramGB} GB RAM
                        </span>
                        <span className="text-[10.5px] font-mono tabular-nums px-1.5 py-0.5 rounded-[5px] bg-white/[0.05] border border-white/[0.08] text-[#8B8E98]">
                          {perfInfo.specs.cpuCores} Cores
                        </span>
                        <span className="text-[10.5px] font-mono truncate max-w-[200px] px-1.5 py-0.5 rounded-[5px] bg-white/[0.05] border border-white/[0.08] text-[#8B8E98]">
                          {perfInfo.specs.gpuLabel}
                        </span>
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
                            className={`h-[24px] px-2.5 text-[12px] font-medium transition-colors flex items-center gap-1.5 ${
                              active
                                ? 'apple-segmented-active'
                                : 'text-[#8B8E98] hover:text-white rounded-[6px]'
                            }`}
                          >
                            {active && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />}
                            <span>{opt.label}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  {perfInfo.recommendedMode === 'normal' && perfInfo.mode === 'advanced' && (
                    <div className="rounded-[8px] px-2.5 py-1.5 bg-[#F59E0B]/[0.12] border border-[#F59E0B]/30 text-[11.5px] text-[#FCD34D] flex items-start gap-2 leading-snug">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                      <span>
                        Normal Mode is recommended for this PC. Running Advanced Mode may cause
                        overheating, lag, or slow exports.
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* App Behavior Section */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
                  App Behavior
                </div>
                <div className="studio-card divide-y divide-white/[0.07]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="text-[13px] font-medium text-white">
                      Show app in the taskbar
                    </div>
                    <AppleBlueSwitch
                      ariaLabel="Show app in the taskbar"
                      checked={prefs.showInTaskbar}
                      onToggle={handleToggleTaskbar}
                    />
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-white">
                        Hide from taskbar while recording
                      </div>
                      <div className="text-[11px] text-[#8B8E98] mt-0.5">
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

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-white">Launch at login</div>
                      <div className="text-[11px] text-[#8B8E98] mt-0.5">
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
              <div className="space-y-1.5">
                <div>
                  <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
                    Storage
                  </div>
                  <p className="text-[11px] text-[#8B8E98]/85 mt-0.5 px-0.5">
                    Changing this location affects future recordings. Existing files stay in their
                    current folders.
                  </p>
                </div>

                <div className="studio-card divide-y divide-white/[0.07]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-medium text-white">
                          Recordings Folder
                        </span>
                        <InfoTooltipBadge text="Destination folder where newly captured video, webcam, and event telemetry files are saved." />
                      </div>
                      <div className="text-[11px] font-mono text-[#8B8E98] mt-0.5 truncate">
                        {appInfo.recordingsDir}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => window.electronAPI?.openFolder?.(appInfo.recordingsDir)}
                        className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
                      >
                        Open…
                      </button>
                      <button
                        type="button"
                        onClick={handleChangeRecordingsFolder}
                        className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
                      >
                        Change…
                      </button>
                    </div>
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-medium text-white">
                          Projects Folder
                        </span>
                        <InfoTooltipBadge text="Contains rendered MP4 exports and companion project state files." />
                      </div>
                      <div className="text-[11px] font-mono text-[#8B8E98] mt-0.5 truncate">
                        {appInfo.projectsDir}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.electronAPI?.openFolder?.(appInfo.projectsDir)}
                      className="btn-studio-secondary h-[28px] px-2.5 text-[12px] shrink-0"
                    >
                      Open…
                    </button>
                  </div>
                </div>
              </div>

              {/* Updates Section */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-1.5 px-0.5">
                  <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98]">
                    Software Update
                  </span>
                  <InfoTooltipBadge
                    text={`${APP_HANDLE} keeps builds verified locally with optional background checks and release channel control.`}
                  />
                </div>

                <div className="studio-card divide-y divide-white/[0.07]">
                  <div className="px-3.5 py-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[13px] font-medium text-white">
                            Installed Version
                          </span>
                          <span className="font-mono tabular-nums text-[11px] font-medium px-1.5 py-0.5 rounded-[5px] bg-white/[0.06] border border-white/[0.08] text-[#F4F4F6]/85">
                            v{appInfo.appVersion}
                          </span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 text-[11px] mt-1 ${
                            updaterState.status === 'error'
                              ? 'text-[#FF3B4E]'
                              : 'text-[#34D399]'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="tabular-nums">{updateStatusText}</span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 max-w-[270px]">
                        {updaterState.status === 'available' && (
                          <button
                            type="button"
                            onClick={() => window.electronAPI?.downloadUpdate?.()}
                            className="btn-studio-primary h-[28px] px-2.5 text-[12px]"
                          >
                            Download
                          </button>
                        )}
                        {updaterState.status === 'downloaded' && (
                          <button
                            type="button"
                            onClick={() => window.electronAPI?.installUpdate?.()}
                            className="btn-studio-primary h-[28px] px-2.5 text-[12px]"
                          >
                            Restart &amp; Update
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleCheckUpdates}
                          disabled={checkingUpdates || updaterState.status === 'downloading'}
                          className="btn-studio-secondary h-[28px] px-2.5 disabled:opacity-60 text-[12px]"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${checkingUpdates ? 'animate-spin' : ''}`}
                          />
                          <span>{checkingUpdates ? 'Checking…' : 'Check Now'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setReleaseNotesOpen(true)}
                          className="btn-studio-secondary h-[28px] px-2.5 text-[12px] text-white"
                        >
                          Release Notes
                        </button>
                      </div>
                    </div>

                    {updaterState.status === 'downloading' && (
                      <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[var(--accent)] transition-all duration-150"
                          style={{ width: `${Math.max(4, Math.min(100, updaterState.percent ?? 0))}%` }}
                        />
                      </div>
                    )}
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-white">
                        Automatically download updates
                      </div>
                      <div className="text-[11px] text-[#8B8E98] mt-0.5">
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
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-white tracking-tight">
                    Recording
                  </h2>
                  <InfoTooltipBadge
                    text={`Manage device capture permissions, control visibility during capture, and ${APP_HANDLE} recorder defaults.`}
                  />
                </div>
              </div>

              {/* Permissions Section */}
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98]">Permissions</div>
                    <div className="text-[11.5px] text-[#8B8E98] mt-0.5">
                      Manage access to your screen, microphone and camera.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={checkMediaPermissions}
                    disabled={checkingPerms}
                    className="btn-studio-secondary h-[28px] px-2.5 disabled:opacity-60 text-[12px] shrink-0"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingPerms ? 'animate-spin' : ''}`} />
                    <span>{checkingPerms ? 'Checking…' : 'Check Again'}</span>
                  </button>
                </div>

                <div className="studio-card divide-y divide-white/[0.07]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-[6px] bg-white/[0.06] flex items-center justify-center text-[#F4F4F6]/80">
                        <Mic className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-medium text-white">Microphone</span>
                        <InfoTooltipBadge text="Required for capturing voiceover audio and generating Audio Captions." />
                      </div>
                    </div>
                    <PermissionBadge status={micPerm} />
                  </div>

                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <div className="w-6 h-6 rounded-[6px] bg-white/[0.06] flex items-center justify-center text-[#F4F4F6]/80">
                        <Camera className="w-3.5 h-3.5" />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-medium text-white">Camera</span>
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

                  {isMacPlatform && (
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-6 h-6 rounded-[6px] bg-white/[0.06] flex items-center justify-center text-[#F4F4F6]/80">
                          <Monitor className="w-3.5 h-3.5" />
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-medium text-white">
                            Screen Recording
                          </span>
                          <InfoTooltipBadge text="Required by macOS to capture your display and application windows." />
                        </div>
                      </div>
                      <PermissionBadge status={screenPerm} />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setPermHelperOpen(true)}
                    className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#34D399]" />
                    <span>Review Permission Setup</span>
                  </button>
                  {isMacPlatform &&
                    (micPerm !== 'granted' || camPerm !== 'granted' || screenPerm !== 'granted') && (
                      <button
                        type="button"
                        onClick={async () => {
                          await window.electronAPI?.requestMediaPermission?.('microphone', false)
                          await window.electronAPI?.requestMediaPermission?.('camera', false)
                          await checkMediaPermissions()
                        }}
                        className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
                      >
                        Request Access
                      </button>
                    )}
                </div>
              </div>

              {/* Hide Recording Controls Card */}
              <div className="studio-card px-3.5 py-2.5 flex items-center justify-between gap-4">
                <div>
                  <div className="text-[13px] font-medium text-white">
                    Hide recording controls from captured video
                  </div>
                  <div className="text-[11px] text-[#8B8E98] mt-0.5 leading-relaxed">
                    Controls stay visible on your desktop and are hidden from captured video.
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
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
                  Capture Defaults
                </div>
                <div className="studio-card divide-y divide-white/[0.07]">
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-white">Default Countdown</div>
                      <div className="text-[11px] text-[#8B8E98] mt-0.5">
                        Applied automatically to the capture timer.
                      </div>
                    </div>
                    <div className="apple-segmented flex items-center gap-0.5">
                      {([0, 3, 5] as const).map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            updatePrefs({ defaultCountdown: sec })
                          }}
                          className={`h-[22px] px-2.5 text-[11.5px] font-mono transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            prefs.defaultCountdown === sec
                              ? 'apple-segmented-active'
                              : 'text-[#8B8E98] hover:text-white rounded-[6px]'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>

                  {!isMacPlatform && (
                    <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-medium text-white">
                            Cursor-Free Capture (FFmpeg)
                          </span>
                          <span
                            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-[5px] ${
                              prefs.preferFfmpegCapture
                                ? 'bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30'
                                : 'bg-white/[0.06] text-[#8B8E98]'
                            }`}
                          >
                            -draw_mouse 0
                          </span>
                        </div>
                        <div className="text-[11px] text-[#8B8E98] mt-0.5">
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
                  )}

                  {!isNormalMode && (
                    <>
                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[13px] font-medium text-white">
                              Hardware Acceleration (GPU)
                            </span>
                            <span
                              className={`text-[10.5px] font-mono px-1.5 py-0.5 rounded-[5px] border ${
                                hwEncoder.loading
                                  ? 'bg-white/[0.06] text-[#8B8E98] border-white/[0.08]'
                                  : hwEncoder.available
                                  ? 'bg-[#34D399]/14 text-[#34D399] border-[#34D399]/30'
                                  : 'bg-white/[0.06] text-[#8B8E98] border-white/[0.08]'
                              }`}
                            >
                              {hwEncoder.loading
                                ? 'Detecting…'
                                : hwEncoder.available
                                ? `Detected: ${hwEncoder.label}`
                                : 'CPU Only (x264)'}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#8B8E98] mt-0.5">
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

                      <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                        <div>
                          <div className="text-[13px] font-medium text-white">
                            Capture Frame Rate
                          </div>
                          <div className="text-[11px] text-[#8B8E98] mt-0.5">
                            FFmpeg grabber frame rate (30 FPS or 60 FPS).
                          </div>
                        </div>
                        <div className="apple-segmented flex items-center gap-0.5">
                          {([30, 60] as const).map((fps) => (
                            <button
                              key={fps}
                              type="button"
                              onClick={() => updatePrefs({ captureFps: fps })}
                              className={`h-[22px] px-2.5 text-[11.5px] font-mono transition-colors ${
                                prefs.captureFps === fps
                                  ? 'apple-segmented-active'
                                  : 'text-[#8B8E98] hover:text-white rounded-[6px]'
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
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-white tracking-tight">
                    Motion
                  </h2>
                  <InfoTooltipBadge text="Motion presets configure click zoom timing, easing curves, cursor size, hover dampening, and click bounce together." />
                </div>
                <p className="text-[12px] text-[#8B8E98] mt-0.5 leading-relaxed">
                  Changes affect this project and are remembered for new projects. Saved projects keep
                  their own settings.
                </p>
              </div>

              <div className="studio-card divide-y divide-white/[0.07]">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-white">
                      Automatically add zooms
                    </div>
                    <div className="text-[11px] text-[#8B8E98] mt-0.5">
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

              <div className="space-y-1.5">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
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
                      className={`studio-card p-3 cursor-pointer transition-all duration-150 flex items-center justify-between gap-4 ${
                        selected
                          ? 'border-[var(--accent-border)] ring-1 ring-[var(--accent-soft)]'
                          : 'border-white/[0.08] hover:border-white/[0.16]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div
                          className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                            selected
                              ? 'bg-[var(--accent)] border-[var(--accent)]'
                              : 'bg-transparent border-white/25'
                          }`}
                        >
                          {selected && (
                            <span
                              className="w-1.5 h-1.5 rounded-full"
                              style={{ backgroundColor: 'var(--accent-fg)' }}
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-white">{cfg.name}</div>
                          <div className="text-[11px] text-[#8B8E98] mt-0.5 leading-snug">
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
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-[16px] font-semibold text-white tracking-tight">
                    AI Transcription (Groq)
                  </h2>
                  {savedGroqApiKey ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2 py-0.5 rounded-[5px] bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                      Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2 py-0.5 rounded-[5px] bg-white/[0.06] text-[#8B8E98] border border-white/[0.08]">
                      Not set
                    </span>
                  )}
                </div>
                <p className="text-[12px] text-[#8B8E98] mt-0.5 leading-relaxed">
                  Configure your Groq Whisper API key once to enable synced captions and fast
                  transcription for recordings and pre-made videos.
                </p>
              </div>

              {/* Groq API Key Card */}
              <div className="studio-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    <span className="text-[13px] font-medium text-white">Groq API Key</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      window.electronAPI?.openExternalUrl?.('https://console.groq.com/keys')
                    }
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#D4D4D8] hover:text-white hover:underline"
                  >
                    <span>console.groq.com/keys</span>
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
                      className="mac-input w-full pl-2.5 pr-8 text-[12.5px] font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setShowGroqKey((v) => !v)}
                      title={showGroqKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8B8E98] hover:text-white p-0.5"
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
                    className="btn-studio-primary h-[28px] px-3.5 text-[12.5px] shrink-0"
                  >
                    Save
                  </button>
                </div>

                {groqSaveStatus && (
                  <div className="flex items-center">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-medium px-2 py-0.5 rounded-[5px] border ${
                        groqSaveStatus === 'Saved'
                          ? 'bg-[#34D399]/14 text-[#34D399] border-[#34D399]/30'
                          : 'bg-[#FF3B4E]/15 text-[#FF3B4E] border-[#FF3B4E]/30'
                      }`}
                    >
                      {groqSaveStatus}
                    </span>
                  </div>
                )}

                <p className="text-[11px] text-[#8B8E98]">
                  Stored locally in your {APP_HANDLE} settings file and never shared anywhere except
                  official Groq Whisper API requests.
                </p>
              </div>

              {/* Default Whisper Model Selector */}
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98] px-0.5">
                  Default Whisper Model
                </div>
                <div className="studio-card divide-y divide-white/[0.07]">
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
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-white/[0.03] transition-colors"
                      >
                        <div>
                          <div className="text-[13px] font-medium text-white flex items-center gap-2">
                            <span>{item.title}</span>
                          </div>
                          <div className="text-[11px] text-[#8B8E98] mt-0.5">{item.desc}</div>
                        </div>
                        <span
                          className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent)]'
                              : 'border-white/25 bg-transparent'
                          }`}
                        >
                          {selected && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent-fg)]" />}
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
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div>
                <h2 className="text-[16px] font-semibold text-white tracking-tight">
                  Keyboard Shortcuts
                </h2>
                <p className="text-[12px] text-[#8B8E98] mt-0.5">
                  Global capture hotkeys and Studio Editor keyboard shortcuts.
                </p>
              </div>

              <div className="studio-card divide-y divide-white/[0.07]">
                {[
                  { keys: 'Ctrl + Shift + R', label: 'Start / Stop Recording', sub: 'Global desktop hotkey' },
                  {
                    keys: 'Alt + H',
                    label: 'Hide / Show Recording Bar',
                    sub: 'Collapse floating controls into a subtle corner peek dot',
                  },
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
                    className="px-3.5 py-2 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-white">{item.label}</div>
                      <div className="text-[11px] text-[#8B8E98]">{item.sub}</div>
                    </div>
                    <kbd className="kbd-cap px-2 py-0.5 text-[11px] shrink-0">
                      {item.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ───────── ACCOUNT TAB (LOCAL PROFILE) ───────── */}
          {activeTab === 'account' && (
            <div className="max-w-[540px] space-y-4 pr-2 pb-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-white tracking-tight">
                    Local Profile
                  </h2>
                  <p className="text-[12px] text-[#8B8E98] mt-0.5">
                    Stored 100% locally on your machine—no login, cloud sync, or account required.
                  </p>
                </div>
                <div
                  className="w-10 h-10 rounded-full text-[14px] font-bold flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
                >
                  {initials}
                </div>
              </div>

              <div className="studio-card divide-y divide-white/[0.07]">
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-white">Creator Display Name</div>
                    <div className="text-[11px] text-[#8B8E98] mt-0.5">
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
                    className="mac-input w-48 px-2.5"
                  />
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-white">Avatar Initials</div>
                    <div className="text-[11px] text-[#8B8E98] mt-0.5">
                      1–2 letters displayed in the badge.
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
                    className="mac-input w-20 text-center font-mono font-semibold uppercase px-2.5"
                  />
                </div>

                <div className="px-3.5 py-2.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-[13px] font-medium text-white">Default Creator @Handle</div>
                    <div className="text-[11px] text-[#8B8E98] mt-0.5">
                      Used as default watermark &amp; Mobile template handle tag.
                    </div>
                  </div>
                  <input
                    type="text"
                    value={prefs.defaultHandle}
                    maxLength={32}
                    onChange={(e) => updatePrefs({ defaultHandle: e.target.value })}
                    placeholder={APP_HANDLE}
                    className="mac-input w-48 font-mono px-2.5"
                  />
                </div>
              </div>
            </div>
          )}
          </div>
        </section>

        {/* ── Nested Bento Sheets ── */}
        {permHelperOpen && (
          <div
            onClick={() => setPermHelperOpen(false)}
            className="absolute inset-0 z-20 bg-black/65 backdrop-blur-sm flex items-center justify-center p-6 animate-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bento-island glass-elevated rounded-[14px] p-5 space-y-3.5 animate-modal-enter"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#34D399]" />
                  <h3 className="text-[14px] font-semibold text-white">Permission Setup Guide</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPermHelperOpen(false)}
                  className="mac-toolbar-btn w-6 h-6"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[12px] text-[#8B8E98] leading-relaxed">
                If your {isMacPlatform ? 'Screen Recording, Microphone, or Camera' : 'Microphone or Camera'} shows{' '}
                <strong>Denied</strong> or <strong>Unavailable</strong>, enable desktop app access in{' '}
                {isMacPlatform
                  ? 'macOS System Settings → Privacy & Security'
                  : 'Windows Privacy Settings'}{' '}
                and click <strong>Re-check Permissions</strong>.
              </p>
              <div className="space-y-2">
                {isMacPlatform && (
                  <button
                    type="button"
                    onClick={() => window.electronAPI?.openSystemPrivacy?.('screen')}
                    className="btn-studio-secondary w-full h-[32px] px-3 justify-between text-[12.5px]"
                  >
                    <span className="flex items-center gap-2">
                      <Monitor className="w-3.5 h-3.5 text-[#D4D4D8]" />
                      <span>Open Screen Recording Privacy Settings</span>
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 text-[#8B8E98]" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => window.electronAPI?.openSystemPrivacy?.('microphone')}
                  className="btn-studio-secondary w-full h-[32px] px-3 justify-between text-[12.5px]"
                >
                  <span className="flex items-center gap-2">
                    <Mic className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    <span>Open Microphone Privacy Settings</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#8B8E98]" />
                </button>
                <button
                  type="button"
                  onClick={() => window.electronAPI?.openSystemPrivacy?.('camera')}
                  className="btn-studio-secondary w-full h-[32px] px-3 justify-between text-[12.5px]"
                >
                  <span className="flex items-center gap-2">
                    <Camera className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    <span>Open Camera Privacy Settings</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-[#8B8E98]" />
                </button>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={checkMediaPermissions}
                  className="btn-studio-primary h-[28px] px-3 text-[12.5px]"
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
            className="absolute inset-0 z-30 bg-black/65 flex items-center justify-center p-6 animate-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bento-island glass-elevated rounded-[14px] p-5 space-y-3 animate-modal-enter"
            >
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#D4D4D8]" />
                <h3 className="text-[14px] font-semibold text-white">
                  Switch to {pendingModeSwitch === 'advanced' ? 'Advanced' : 'Normal'} Mode?
                </h3>
              </div>
              <p className="text-[12.5px] text-[#F4F4F6]/80 leading-relaxed">
                Switching to {pendingModeSwitch === 'advanced' ? 'Advanced' : 'Normal'} Mode will
                restart {appInfo.appName} to cleanly apply performance settings.
              </p>
              {pendingModeSwitch === 'advanced' && perfInfo.recommendedMode === 'normal' && (
                <div className="rounded-[8px] px-2.5 py-1.5 bg-[#F59E0B]/[0.12] border border-[#F59E0B]/30 text-[11.5px] text-[#FCD34D] flex items-start gap-2 leading-snug">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
                  <span>
                    Warning: Choosing Advanced Mode on a low-end PC may cause overheating, lag, or
                    slow exports.
                  </span>
                </div>
              )}
              {modeSwitchError && (
                <div className="rounded-[8px] px-2.5 py-1.5 bg-[#FF3B4E]/15 border border-[#FF3B4E]/35 text-[11.5px] text-[#FF3B4E]">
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
                  className="btn-studio-secondary h-[28px] px-3 text-[12.5px]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={restartingForMode}
                  onClick={handleConfirmPerformanceModeSwitch}
                  className="btn-studio-primary h-[28px] px-3.5 text-[12.5px]"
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
            className="absolute inset-0 z-20 bg-black/65 backdrop-blur-sm flex items-center justify-center p-6"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bento-island glass-elevated rounded-[14px] p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D4D4D8]" />
                  <h3 className="text-[14px] font-semibold text-white">
                    {APP_HANDLE} v{updaterState.version || appInfo.appVersion} Release Notes
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReleaseNotesOpen(false)}
                  className="mac-toolbar-btn w-6 h-6"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {updaterState.releaseNotes?.trim() ? (
                <div className="max-h-60 overflow-y-auto text-[12px] text-[#F4F4F6]/80 whitespace-pre-wrap leading-relaxed pr-1">
                  {updaterState.releaseNotes.replace(/<[^>]+>/g, '').trim()}
                </div>
              ) : (
                <ul className="space-y-1.5 text-[12px] text-[#F4F4F6]/80 list-disc pl-4 leading-relaxed">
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
                  className="btn-studio-primary h-[28px] px-3.5 text-[12.5px]"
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
