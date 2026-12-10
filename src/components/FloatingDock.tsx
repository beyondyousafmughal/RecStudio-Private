import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  FileText,
  Flag,
  GripVertical,
  Home,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PenTool,
  Play,
  Square,
  Timer,
  Video,
  VideoOff,
  Volume2,
  X,
} from 'lucide-react'
import { useRecorder } from '../hooks/useRecorder'
import { loadStudioPreferences } from '../utils/libraryStore'
import { APP_NAME } from '../constants/brand'

type PopoverKind = 'audio' | 'webcam' | null
type CountdownOption = 0 | 3 | 5

interface MicMeterEntry {
  deviceId: string
  label: string
}

interface CamEntry {
  deviceId: string
  label: string
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function FloatingDock() {
  const {
    state,
    elapsed,
    isPaused,
    markerCount,
    isFullCam,
    webcamActive,
    micActive,
    micLevels,
    warning,
    clearWarning,
    startRecording,
    stopRecording,
    togglePause,
    dropMarker,
    toggleFullCam,
  } = useRecorder({ fromDock: true })

  const [selectedSource, setSelectedSource] = useState<DesktopSource | null>(null)
  const [selectedCrop, setSelectedCrop] = useState<PickerCropRect | null>(null)
  const [sourceLabel, setSourceLabel] = useState<string>('Pick source')

  const [micEnabled, setMicEnabled] = useState(() => loadStudioPreferences().defaultMicEnabled)
  const [micDeviceId, setMicDeviceId] = useState('')
  const [sysAudioEnabled, setSysAudioEnabled] = useState(
    () => loadStudioPreferences().defaultSysAudioEnabled
  )

  const [webcamEnabled, setWebcamEnabled] = useState(false)
  const [webcamDeviceId, setWebcamDeviceId] = useState('')

  const [countdownOption, setCountdownOption] = useState<CountdownOption>(
    () => loadStudioPreferences().defaultCountdown
  )
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null)
  const [activePopover, setActivePopover] = useState<PopoverKind>(null)

  const stateRef = useRef(state)
  stateRef.current = state

  useEffect(() => {
    const syncPrefs = () => {
      const p = loadStudioPreferences()
      setCountdownOption(p.defaultCountdown)
      setMicEnabled(p.defaultMicEnabled)
      setSysAudioEnabled(p.defaultSysAudioEnabled)
    }
    const handleStorage = (e: StorageEvent) => {
      if (e.key !== 'recstudio_studio_preferences_v1') return
      if (stateRef.current !== 'idle') return
      syncPrefs()
    }
    window.addEventListener('storage', handleStorage)
    window.addEventListener('recstudio:prefs-updated', syncPrefs)
    return () => {
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener('recstudio:prefs-updated', syncPrefs)
    }
  }, [])

  // Multi-mic live meter state
  const [mics, setMics] = useState<MicMeterEntry[]>([])
  const [micMeterMap, setMicMeterMap] = useState<Record<string, number>>({})
  const meterStreamsRef = useRef<MediaStream[]>([])
  const meterCtxRef = useRef<AudioContext | null>(null)
  const meterRafRef = useRef<number | null>(null)

  // Webcam popover live preview state
  const [cams, setCams] = useState<CamEntry[]>([])
  const [camPreviewReady, setCamPreviewReady] = useState(false)
  const [camPreviewError, setCamPreviewError] = useState<string | null>(null)
  const camPreviewVideoRef = useRef<HTMLVideoElement | null>(null)
  const camPreviewStreamRef = useRef<MediaStream | null>(null)

  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const markerFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [markerFlash, setMarkerFlash] = useState(false)

  useEffect(() => {
    return () => {
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
      if (markerFlashTimerRef.current) {
        clearTimeout(markerFlashTimerRef.current)
        markerFlashTimerRef.current = null
      }
    }
  }, [])
  const [teleprompterOpen, setTeleprompterOpen] = useState(false)
  const [annotateActive, setAnnotateActive] = useState(false)
  const [performanceMode, setPerformanceMode] = useState<'normal' | 'advanced'>(() => {
    try {
      const c = localStorage.getItem('recstudio_perf_mode_cache')
      if (c === 'advanced' || c === 'normal') return c
    } catch {
      // ignore
    }
    return 'normal'
  })
  const isNormalMode = performanceMode === 'normal'

  useEffect(() => {
    window.electronAPI
      ?.getPerformanceMode?.()
      .then((info) => {
        if (info?.mode) {
          setPerformanceMode(info.mode)
          document.documentElement.setAttribute('data-perf-mode', info.mode)
        }
      })
      .catch(() => {})
    const offPerf = window.electronAPI?.onPerformanceModeChanged?.((p) => {
      if (p?.mode) {
        setPerformanceMode(p.mode)
        document.documentElement.setAttribute('data-perf-mode', p.mode)
      }
    })
    return () => {
      offPerf?.()
    }
  }, [])

  useEffect(() => {
    window.electronAPI?.getTeleprompterState?.().then((s) => setTeleprompterOpen(Boolean(s?.open))).catch(() => {})
    const offTp = window.electronAPI?.onTeleprompterState?.((p) => setTeleprompterOpen(Boolean(p.open)))
    let offAnn: (() => void) | undefined
    if (!isNormalMode) {
      window.electronAPI?.getAnnotationState?.().then((s) => setAnnotateActive(Boolean(s?.active))).catch(() => {})
      offAnn = window.electronAPI?.onAnnotationMode?.((p) => setAnnotateActive(Boolean(p.active)))
    } else {
      setAnnotateActive(false)
    }
    return () => {
      offTp?.()
      offAnn?.()
    }
  }, [isNormalMode])

  const lastIgnoreMouseRef = useRef<boolean | null>(null)
  const isPointerDownRef = useRef(false)

  const stopAllMeterResources = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current)
      meterRafRef.current = null
    }
    for (const s of meterStreamsRef.current) {
      s.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
    }
    meterStreamsRef.current = []
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {})
      meterCtxRef.current = null
    }
    setMicMeterMap({})
  }, [])

  const stopCamPreview = useCallback(() => {
    setCamPreviewReady(false)
    if (camPreviewStreamRef.current) {
      camPreviewStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
      camPreviewStreamRef.current = null
    }
    if (camPreviewVideoRef.current) {
      camPreviewVideoRef.current.srcObject = null
    }
  }, [])

  // Smart click-through for empty transparent overlay area (only sends IPC when state changes)
  useEffect(() => {
    const syncIgnoreForPoint = (clientX: number, clientY: number, target?: EventTarget | null) => {
      if (isPointerDownRef.current) {
        if (lastIgnoreMouseRef.current !== false) {
          lastIgnoreMouseRef.current = false
          window.electronAPI?.setDockIgnoreMouse?.(false)
        }
        return
      }
      const directHit =
        target instanceof Element && Boolean(target.closest('[data-dock-interactive="true"]'))
      const pointHit = Boolean(
        document.elementFromPoint(clientX, clientY)?.closest('[data-dock-interactive="true"]')
      )
      const nextIgnore = !(directHit || pointHit)
      if (nextIgnore !== lastIgnoreMouseRef.current) {
        lastIgnoreMouseRef.current = nextIgnore
        window.electronAPI?.setDockIgnoreMouse?.(nextIgnore)
      }
    }

    const onMouseMove = (e: MouseEvent) => {
      syncIgnoreForPoint(e.clientX, e.clientY, e.target)
    }

    const onMouseDown = (e: MouseEvent) => {
      const hit =
        (e.target instanceof Element && Boolean(e.target.closest('[data-dock-interactive="true"]'))) ||
        Boolean(document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-dock-interactive="true"]'))
      if (hit) {
        isPointerDownRef.current = true
        if (lastIgnoreMouseRef.current !== false) {
          lastIgnoreMouseRef.current = false
          window.electronAPI?.setDockIgnoreMouse?.(false)
        }
      }
    }

    const onMouseUp = (e: MouseEvent) => {
      isPointerDownRef.current = false
      syncIgnoreForPoint(e.clientX, e.clientY, e.target)
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true })
    window.addEventListener('mousedown', onMouseDown, { passive: true })
    window.addEventListener('mouseup', onMouseUp, { passive: true })
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mousedown', onMouseDown)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [])

  // Close open popover smoothly when user clicks outside onto another app
  useEffect(() => {
    if (!window.electronAPI?.onDockBlur) return
    return window.electronAPI.onDockBlur(() => {
      setActivePopover(null)
      isPointerDownRef.current = false
      lastIgnoreMouseRef.current = true
      window.electronAPI?.setDockIgnoreMouse?.(true)
    })
  }, [])

  // Listen to selection completed by the fullscreen Visual Source Picker
  useEffect(() => {
    if (!window.electronAPI?.onVisualPickerSelected) return
    return window.electronAPI.onVisualPickerSelected((payload) => {
      setSelectedSource(payload.source)
      setSelectedCrop(payload.cropRect ?? null)
      setSourceLabel(payload.displayLabel || payload.source.name)
    })
  }, [])

  // Live Multi-Mic enumeration + per-mic AnalyserNode stream lifecycle (deferred 120ms so opening spring stays 60fps)
  useEffect(() => {
    if (activePopover !== 'audio' || state !== 'idle' || countdownRemaining !== null) {
      stopAllMeterResources()
      return
    }

    let cancelled = false
    let deferTimer: ReturnType<typeof setTimeout> | null = null

    async function initLiveMultiMicMeters() {
      try {
        let list = await navigator.mediaDevices.enumerateDevices()
        let audioInputs = list.filter((d) => d.kind === 'audioinput')
        const needsPerm = audioInputs.some((d) => !d.label)
        if (needsPerm) {
          try {
            const temp = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
            temp.getTracks().forEach((t) => t.stop())
            list = await navigator.mediaDevices.enumerateDevices()
            audioInputs = list.filter((d) => d.kind === 'audioinput')
          } catch {
            // proceed cleanly with fallback labels
          }
        }
        if (cancelled) return

        const entries: MicMeterEntry[] = audioInputs.map((d, i) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${i + 1}`,
        }))
        setMics(entries)

        if (entries.length === 0) return

        const ctx = new AudioContext()
        meterCtxRef.current = ctx
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {})
        }
        const analysers: Array<{
          deviceId: string
          analyser: AnalyserNode
          buf: Uint8Array<ArrayBuffer>
        }> = []

        for (const dev of entries.slice(0, 8)) {
          if (cancelled) break
          try {
            const stream = await navigator.mediaDevices.getUserMedia({
              audio: {
                deviceId: dev.deviceId ? { exact: dev.deviceId } : undefined,
                echoCancellation: false,
                noiseSuppression: false,
              },
              video: false,
            })
            if (cancelled) {
              stream.getTracks().forEach((t) => t.stop())
              continue
            }
            meterStreamsRef.current.push(stream)
            const src = ctx.createMediaStreamSource(stream)
            const analyser = ctx.createAnalyser()
            analyser.fftSize = 128
            analyser.smoothingTimeConstant = 0.65
            src.connect(analyser)
            analysers.push({
              deviceId: dev.deviceId,
              analyser,
              buf: new Uint8Array(new ArrayBuffer(analyser.fftSize)),
            })
          } catch {
            // Skip any virtual/busy device without breaking remaining meters
          }
        }

        if (cancelled || analysers.length === 0) {
          stopAllMeterResources()
          return
        }

        let lastMeterCommitAt = 0
        const sample = () => {
          if (cancelled) return
          const now = performance.now()
          if (lastMeterCommitAt === 0 || now - lastMeterCommitAt >= 66) {
            lastMeterCommitAt = now
            const nextMap: Record<string, number> = {}
            for (const item of analysers) {
              item.analyser.getByteTimeDomainData(item.buf)
              let sum = 0
              for (let i = 0; i < item.buf.length; i++) {
                const v = (item.buf[i] - 128) / 128
                sum += v * v
              }
              const rms = Math.sqrt(sum / item.buf.length)
              nextMap[item.deviceId] = Math.min(1, Math.max(0, rms * 3.8))
            }
            setMicMeterMap(nextMap)
          }
          meterRafRef.current = requestAnimationFrame(sample)
        }
        meterRafRef.current = requestAnimationFrame(sample)
      } catch (err) {
        stopAllMeterResources()
        console.warn('[Dock Audio Popover] Mic metering unavailable:', err)
      }
    }

    deferTimer = setTimeout(() => {
      if (!cancelled) initLiveMultiMicMeters()
    }, 120)

    return () => {
      cancelled = true
      if (deferTimer) clearTimeout(deferTimer)
      stopAllMeterResources()
    }
  }, [activePopover, state, countdownRemaining, stopAllMeterResources])

  // Webcam popover enumeration & deferred live preview (ONLY streams when a camera is active)
  useEffect(() => {
    if (activePopover !== 'webcam' || state !== 'idle' || countdownRemaining !== null) {
      stopCamPreview()
      return
    }

    let cancelled = false
    let deferTimer: ReturnType<typeof setTimeout> | null = null

    async function initWebcamPopover() {
      try {
        let list = await navigator.mediaDevices.enumerateDevices()
        let videoInputs = list.filter((d) => d.kind === 'videoinput')
        if (videoInputs.some((d) => !d.label)) {
          try {
            const temp = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
            temp.getTracks().forEach((t) => t.stop())
            list = await navigator.mediaDevices.enumerateDevices()
            videoInputs = list.filter((d) => d.kind === 'videoinput')
          } catch {
            // ignore
          }
        }
        if (cancelled) return

        const entries: CamEntry[] = videoInputs.map((d, i) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${i + 1}`,
        }))
        setCams(entries)

        // Only open a live preview stream when webcam is actually enabled/selected
        if (!webcamEnabled) {
          setCamPreviewError(null)
          stopCamPreview()
          return
        }

        const targetId = webcamDeviceId || entries[0]?.deviceId || ''
        if (!targetId) {
          setCamPreviewError('No camera detected')
          return
        }

        setCamPreviewError(null)
        stopCamPreview()
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: targetId }, width: { ideal: 640 }, height: { ideal: 360 } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        camPreviewStreamRef.current = stream
        if (camPreviewVideoRef.current) {
          camPreviewVideoRef.current.srcObject = stream
          camPreviewVideoRef.current.play().catch(() => {})
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : 'Camera busy or permission denied'
          setCamPreviewError(msg || 'Camera unavailable')
          setCamPreviewReady(false)
        }
      }
    }

    deferTimer = setTimeout(() => {
      if (!cancelled) initWebcamPopover()
    }, 120)

    return () => {
      cancelled = true
      if (deferTimer) clearTimeout(deferTimer)
      stopCamPreview()
    }
  }, [activePopover, webcamEnabled, webcamDeviceId, state, countdownRemaining, stopCamPreview])

  const beginCaptureNow = useCallback(
    async (src: DesktopSource, crop: PickerCropRect | null) => {
      stopAllMeterResources()
      stopCamPreview()
      setActivePopover(null)
      await window.electronAPI?.setDockProtection?.(true)
      await startRecording(
        src,
        micEnabled,
        sysAudioEnabled,
        webcamEnabled,
        webcamDeviceId,
        micDeviceId,
        crop
      )
    },
    [
      stopAllMeterResources,
      stopCamPreview,
      startRecording,
      micEnabled,
      sysAudioEnabled,
      webcamEnabled,
      webcamDeviceId,
      micDeviceId,
    ]
  )

  const stopInFlightRef = useRef(false)
  const handleStopAndOpenEditor = useCallback(async () => {
    if (stopInFlightRef.current) return
    stopInFlightRef.current = true
    try {
      const saved = await stopRecording()
      await window.electronAPI?.setDockProtection?.(false)?.catch?.(() => {})
      if (saved) {
        await window.electronAPI?.openStudioEditor?.(saved.videoPath, saved.eventsPath)
      }
    } catch (err) {
      console.error('[FloatingDock] Stop & open Editor failed:', err)
    } finally {
      stopInFlightRef.current = false
    }
  }, [stopRecording])

  const handleRecordClick = useCallback(async () => {
    if (state === 'recording' || state === 'saving') return
    if (countdownRemaining !== null) return

    let targetSource = selectedSource
    let targetCrop = selectedCrop

    if (!targetSource) {
      await window.electronAPI?.openVisualSourcePicker?.()
      return
    }

    stopAllMeterResources()
    stopCamPreview()
    setActivePopover(null)

    if (countdownOption === 0) {
      await beginCaptureNow(targetSource, targetCrop)
      return
    }

    await window.electronAPI?.setDockProtection?.(true)
    setCountdownRemaining(countdownOption)
    let left: number = countdownOption
    countdownTimerRef.current = setInterval(() => {
      left -= 1
      if (left <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current)
          countdownTimerRef.current = null
        }
        setCountdownRemaining(null)
        beginCaptureNow(targetSource!, targetCrop)
      } else {
        setCountdownRemaining(left)
      }
    }, 1000)
  }, [
    state,
    countdownRemaining,
    selectedSource,
    selectedCrop,
    stopAllMeterResources,
    stopCamPreview,
    countdownOption,
    beginCaptureNow,
  ])

  const handleCancelCountdown = useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    setCountdownRemaining(null)
    window.electronAPI?.setDockProtection?.(false)
  }, [])

  // Global hotkey Ctrl+Shift+R relayed to Dock
  const hotkeyRef = useRef({
    state,
    countdownRemaining,
    handleRecordClick,
    handleStopAndOpenEditor,
  })
  hotkeyRef.current = {
    state,
    countdownRemaining,
    handleRecordClick,
    handleStopAndOpenEditor,
  }

  useEffect(() => {
    if (!window.electronAPI?.onToggleRecordingHotkey) return
    return window.electronAPI.onToggleRecordingHotkey(() => {
      const cur = hotkeyRef.current
      if (cur.state === 'recording') {
        cur.handleStopAndOpenEditor()
      } else if (cur.state === 'idle' && cur.countdownRemaining === null) {
        cur.handleRecordClick()
      }
    })
  }, [])

  // M key in Recording HUD drops a Highlight Marker
  useEffect(() => {
    if (state !== 'recording') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        dropMarker()
        setMarkerFlash(true)
        if (markerFlashTimerRef.current) clearTimeout(markerFlashTimerRef.current)
        markerFlashTimerRef.current = setTimeout(() => {
          markerFlashTimerRef.current = null
          setMarkerFlash(false)
        }, 380)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state, dropMarker])

  const cycleCountdown = () => {
    setCountdownOption((prev) => (prev === 0 ? 3 : prev === 3 ? 5 : 0))
  }

  const levels = micLevels?.length === 8 ? micLevels : [0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15]

  // ── Recording / Saving HUD State (Invisible in screen capture) ────────────────
  if (state === 'recording' || state === 'saving') {
    return (
      <div className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-6 pb-6 px-6 bg-transparent">
        {warning && (
          <div
            data-dock-interactive="true"
            className="no-drag mb-2 px-3 py-1 rounded-full bg-[#FF9F0A]/15 border border-[#FF9F0A]/40 text-[11px] text-[#FFD60A] flex items-center gap-2 max-w-[540px]"
          >
            <span className="truncate">{warning}</span>
            <button
              type="button"
              onClick={clearWarning}
              aria-label="Dismiss warning"
              className="text-[#FFD60A] hover:text-white shrink-0"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
        <motion.div
          data-dock-interactive="true"
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{ transformOrigin: 'bottom center' }}
          className="h-[50px] px-2.5 rounded-full apple-dock-capsule backdrop-blur-xl border border-white/10 flex items-center gap-2 text-[#F5F5F7]"
        >
          <div
            className="drag-region w-5 h-8 flex items-center justify-center text-white/35 hover:text-white/70 cursor-grab active:cursor-grabbing transition-colors shrink-0"
            title="Drag HUD"
          >
            <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>

          <div className="flex items-center gap-2 no-drag pr-0.5">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                state === 'saving'
                  ? 'bg-[#0A84FF] animate-pulse'
                  : isPaused
                  ? 'bg-[#FF9F0A]'
                  : 'bg-[#EF4444] animate-pulse-rec'
              }`}
            />
            <span className="font-mono text-[13px] font-semibold tabular-nums tracking-tight text-white min-w-[46px]">
              {state === 'saving' ? 'Saving…' : formatTimer(elapsed)}
            </span>
          </div>

          <div className="h-5 w-px bg-white/10 shrink-0" />

          {/* Live Mic Wave */}
          <div
            className="flex items-center gap-1.5 no-drag"
            title={micActive ? 'Mic live' : micEnabled ? 'Mic unavailable' : 'Mic muted'}
          >
            {micActive ? (
              <Mic className="w-3.5 h-3.5 text-[#30D158] shrink-0" strokeWidth={1.75} />
            ) : (
              <MicOff className="w-3.5 h-3.5 text-[#E5E5EA]/55 shrink-0" strokeWidth={1.75} />
            )}
            <div className="flex items-center gap-[3px] h-5 w-10 justify-center">
              {levels.map((lvl, idx) => {
                const hPct =
                  micActive && !isPaused && state === 'recording'
                    ? Math.max(18, Math.min(100, Math.round(lvl * 100)))
                    : 18
                return (
                  <div
                    key={idx}
                    className={`w-[2.5px] rounded-full transition-all duration-75 ${
                      micActive && !isPaused
                        ? lvl > 0.65
                          ? 'bg-[#FF9F0A]'
                          : 'bg-[#30D158]'
                        : 'bg-white/20'
                    }`}
                    style={{ height: `${hPct}%` }}
                  />
                )
              })}
            </div>
          </div>

          <div className="h-5 w-px bg-white/10 shrink-0" />

          <div className="flex items-center gap-1.5 no-drag">
            <button
              type="button"
              onClick={togglePause}
              disabled={state === 'saving'}
              title={isPaused ? 'Resume recording' : 'Pause recording'}
              className="h-8 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.13] active:scale-[0.97] border border-white/10 text-[#F5F5F7] flex items-center gap-1.5 text-[12.5px] font-medium transition-all disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
            >
              {isPaused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-[#30D158] fill-[#30D158]" strokeWidth={1.75} />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-[#FF9F0A]" strokeWidth={1.75} />
                  <span>Pause</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                dropMarker()
                setMarkerFlash(true)
                if (markerFlashTimerRef.current) clearTimeout(markerFlashTimerRef.current)
                markerFlashTimerRef.current = setTimeout(() => {
                  markerFlashTimerRef.current = null
                  setMarkerFlash(false)
                }, 380)
              }}
              disabled={state === 'saving'}
              title="Drop Highlight Marker (M or Ctrl+Shift+M)"
              className={`h-8 px-2.5 rounded-full border text-[12.5px] font-medium flex items-center gap-1.5 active:scale-[0.97] transition-all disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                markerFlash
                  ? 'bg-[#0A84FF]/25 border-[#3B82F6]/60 text-white'
                  : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/10 text-[#F5F5F7]'
              }`}
            >
              <Flag className="w-3.5 h-3.5 text-[#60A5FA]" strokeWidth={1.75} />
              <span>M</span>
              {markerCount > 0 && (
                <span className="font-mono tabular-nums text-[10px] px-1.5 rounded-full bg-[#0A84FF]/25 text-white">
                  {markerCount}
                </span>
              )}
            </button>

            {!isNormalMode && (
              <button
                type="button"
                onClick={() => window.electronAPI?.toggleAnnotation?.()}
                disabled={state === 'saving'}
                title="Live Screen Laser Pen (Ctrl+D)"
                className={`h-8 w-8 rounded-full border flex items-center justify-center active:scale-[0.97] transition-all disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  annotateActive
                    ? 'bg-[#22D3EE]/20 border-[#22D3EE]/60 text-[#22D3EE]'
                    : 'bg-white/[0.06] hover:bg-white/[0.13] border-white/10 text-[#E5E5EA]/85 hover:text-white'
                }`}
              >
                <PenTool className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}

            <button
              type="button"
              onClick={() => window.electronAPI?.toggleTeleprompter?.()}
              disabled={state === 'saving'}
              title="Toggle Invisible Teleprompter"
              className={`h-8 w-8 rounded-full border flex items-center justify-center active:scale-[0.97] transition-all disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                teleprompterOpen
                  ? 'bg-[#0A84FF]/20 border-[#3B82F6]/55 text-[#60A5FA]'
                  : 'bg-white/[0.06] hover:bg-white/[0.13] border-white/10 text-[#E5E5EA]/85 hover:text-white'
              }`}
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            {webcamActive && !isNormalMode && (
              <button
                type="button"
                onClick={toggleFullCam}
                disabled={state === 'saving'}
                title="Toggle Full-Screen Camera (Alt+C)"
                className={`h-8 px-2.5 rounded-full border text-[12.5px] font-medium flex items-center gap-1.5 active:scale-[0.97] transition-all disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
                  isFullCam
                    ? 'bg-[#2580FF] border-[#60A5FA]/70 text-white'
                    : 'bg-white/[0.07] hover:bg-white/[0.13] border-white/10 text-[#E5E5EA]/85 hover:text-white'
                }`}
              >
                <Video className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Full Cam</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleStopAndOpenEditor}
              disabled={state === 'saving'}
              title="Stop Recording & Open in Editor"
              className="h-8 px-3 rounded-full bg-[#EF4444] hover:bg-[#F85149] active:scale-[0.97] disabled:opacity-50 text-white text-[12.5px] font-semibold flex items-center gap-1.5 ring-1 ring-inset ring-white/15 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/70"
            >
              <Square className="w-3 h-3 fill-white" strokeWidth={1.75} />
              <span>Stop</span>
            </button>
          </div>
        </motion.div>
      </div>
    )
  }

  // ── Countdown Pill ───────────────────────────────────────────────────────────
  if (countdownRemaining !== null) {
    return (
      <div className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-6 pb-6 px-6 bg-transparent">
        <motion.div
          data-dock-interactive="true"
          initial={{ scale: 0.94, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{ transformOrigin: 'bottom center' }}
          className="h-[50px] px-3.5 rounded-full apple-dock-capsule backdrop-blur-xl border border-white/10 flex items-center gap-3 text-[#F5F5F7]"
        >
          <span className="w-7 h-7 rounded-full bg-[#EF4444]/20 border border-[#EF4444]/55 text-[#F87171] font-mono tabular-nums text-[13px] font-bold flex items-center justify-center animate-pulse">
            {countdownRemaining}
          </span>
          <span className="text-[13px] font-medium text-[#F5F5F7]/90">
            Recording starts in {countdownRemaining}s…
          </span>
          <button
            type="button"
            onClick={handleCancelCountdown}
            className="no-drag h-8 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 active:scale-[0.97] text-[12px] font-medium text-[#F5F5F7] transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    )
  }

  // ── Launcher Dock Pill + Upward Popovers ─────────────────────────────────────
  return (
    <div className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-6 pb-6 px-6 bg-transparent">
      {/* Upward Popovers (GPU-composited spring animation anchored from bottom center) */}
      <AnimatePresence mode="wait">
        {activePopover === 'audio' && (
          <motion.div
            key="audio-popover"
            data-dock-interactive="true"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="no-drag mb-3 w-[356px] rounded-[14px] glass-elevated p-2.5 text-[#F5F5F7]"
          >
            {/* Computer Audio Toggle Row */}
            <div className="flex items-center justify-between px-2.5 py-2 rounded-[10px] bg-white/[0.04] border border-white/[0.06] mb-2.5">
              <div className="flex items-center gap-2.5">
                <Volume2
                  className={`w-4 h-4 ${sysAudioEnabled ? 'text-[#0A84FF]' : 'text-[#EBEBF5]/60'}`}
                  strokeWidth={1.5}
                />
                <span className="text-[13px] font-medium text-[#F5F5F7]">Computer audio</span>
              </div>
              <button
                role="switch"
                aria-checked={sysAudioEnabled}
                onClick={() => setSysAudioEnabled((v) => !v)}
                className={`toggle ${sysAudioEnabled ? 'bg-[#0A84FF]' : 'bg-[#3A3A3C]'}`}
              >
                <span className={`toggle-thumb ${sysAudioEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#EBEBF5]/35 px-2 mb-1.5">
              MICROPHONE
            </div>

            {/* Turn Off Microphone */}
            <button
              onClick={() => setMicEnabled(false)}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-[12px] transition-colors mb-1 ${
                !micEnabled
                  ? 'bg-white/[0.09] text-white font-medium'
                  : 'text-[#EBEBF5]/75 hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex items-center gap-2">
                <MicOff className="w-3.5 h-3.5 text-[#EBEBF5]/50" strokeWidth={1.5} />
                Turn Off Microphone
              </span>
              {!micEnabled && <Check className="w-3.5 h-3.5 text-[#0A84FF]" strokeWidth={2} />}
            </button>

            {/* All Available Microphones + Live Real-Time Blue Level Meters */}
            <div className="space-y-0.5 max-h-[180px] overflow-y-auto pr-0.5">
              {mics.length === 0 ? (
                <div className="px-2.5 py-2 text-[12px] text-[#EBEBF5]/40">
                  No microphone inputs detected
                </div>
              ) : (
                mics.map((dev) => {
                  const isSelected =
                    micEnabled && (micDeviceId === dev.deviceId || (!micDeviceId && dev === mics[0]))
                  const level = micMeterMap[dev.deviceId] ?? 0
                  return (
                    <button
                      key={dev.deviceId}
                      onClick={() => {
                        setMicDeviceId(dev.deviceId)
                        setMicEnabled(true)
                      }}
                      className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[8px] text-left transition-colors ${
                        isSelected
                          ? 'bg-[#0A84FF]/15 border border-[#0A84FF]/35 text-white'
                          : 'border border-transparent text-[#EBEBF5]/80 hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Mic
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isSelected ? 'text-[#0A84FF]' : 'text-[#EBEBF5]/50'
                          }`}
                          strokeWidth={1.5}
                        />
                        <span className="text-[12px] truncate">{dev.label}</span>
                      </div>

                      {/* Thin Apple Blue live audio meter */}
                      <div className="w-16 h-[3px] rounded-full bg-white/10 overflow-hidden shrink-0">
                        <div
                          className="h-full rounded-full bg-[#0A84FF] transition-[width] duration-75"
                          style={{ width: `${Math.round(level * 100)}%` }}
                        />
                      </div>

                      {isSelected && <Check className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" strokeWidth={2} />}
                    </button>
                  )
                })
              )}
            </div>
          </motion.div>
        )}

        {activePopover === 'webcam' && (
          <motion.div
            key="webcam-popover"
            data-dock-interactive="true"
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="no-drag mb-3 w-[332px] rounded-[14px] glass-elevated p-2.5 text-[#F5F5F7] space-y-2.5"
          >
            {/* Live Camera Preview ONLY when Webcam is enabled; sleek muted state when Off */}
            {webcamEnabled ? (
              <div className="w-full h-[136px] rounded-xl bg-[#0D0D0F] border border-white/[0.08] overflow-hidden relative flex items-center justify-center">
                <video
                  ref={camPreviewVideoRef}
                  muted
                  playsInline
                  onLoadedData={() => setCamPreviewReady(true)}
                  className={`w-full h-full object-cover transition-opacity duration-200 ${
                    camPreviewReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                {!camPreviewReady && (
                  <span className="absolute px-3 text-center text-[11px] text-[#EBEBF5]/45">
                    {camPreviewError
                      ? `Camera unavailable (${camPreviewError})`
                      : cams.length === 0
                      ? 'No camera detected'
                      : 'Starting camera…'}
                  </span>
                )}
              </div>
            ) : (
              <div className="w-full h-10 rounded-xl bg-white/[0.03] border border-white/[0.06] flex items-center justify-center gap-2 text-[12px] text-[#EBEBF5]/45">
                <VideoOff className="w-3.5 h-3.5" strokeWidth={1.5} />
                <span>Camera Off</span>
              </div>
            )}

            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#EBEBF5]/35 px-1.5">
              CAMERA
            </div>

            <button
              onClick={() => setWebcamEnabled(false)}
              className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-[8px] text-[12px] transition-colors ${
                !webcamEnabled
                  ? 'bg-white/[0.09] text-white font-medium'
                  : 'text-[#EBEBF5]/75 hover:bg-white/[0.06]'
              }`}
            >
              <span className="flex items-center gap-2">
                <VideoOff className="w-3.5 h-3.5 text-[#EBEBF5]/50" strokeWidth={1.5} />
                Turn Off Webcam
              </span>
              {!webcamEnabled && <Check className="w-3.5 h-3.5 text-[#0A84FF]" strokeWidth={2} />}
            </button>

            <div className="space-y-0.5 max-h-[180px] overflow-y-auto pr-0.5">
              {cams.map((cam) => {
                const isSelected =
                  webcamEnabled &&
                  (webcamDeviceId === cam.deviceId || (!webcamDeviceId && cam === cams[0]))
                return (
                  <button
                    key={cam.deviceId}
                    onClick={() => {
                      setWebcamDeviceId(cam.deviceId)
                      setWebcamEnabled(true)
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[8px] text-[12px] text-left transition-colors ${
                      isSelected
                        ? 'bg-[#0A84FF]/15 border border-[#0A84FF]/35 text-white'
                        : 'border border-transparent text-[#EBEBF5]/80 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <Video
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-[#0A84FF]' : 'text-[#EBEBF5]/50'
                        }`}
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{cam.label}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 text-[#0A84FF] shrink-0" strokeWidth={2} />}
                  </button>
                )
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {warning && (
        <div
          data-dock-interactive="true"
          className="no-drag mb-2 px-3 py-1 rounded-full bg-[#FF9F0A]/15 border border-[#FF9F0A]/40 text-[11px] text-[#FFD60A] flex items-center gap-2 max-w-[540px]"
        >
          <span className="truncate">{warning}</span>
          <button onClick={clearWarning} className="text-[#FFD60A] hover:text-white">
            ✕
          </button>
        </div>
      )}

      {/* Main Studio Control Capsule */}
      <motion.div
        data-dock-interactive="true"
        initial={{ y: 10, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
        style={{ transformOrigin: 'bottom center' }}
        className="h-[50px] px-2.5 rounded-full apple-dock-capsule backdrop-blur-xl border border-white/10 flex items-center gap-2 text-[#F5F5F7]"
      >
        {/* Primary Group: Drag Handle, Record Trigger & Source Picker */}
        <div className="flex items-center gap-1.5">
          <div
            data-dock-interactive="true"
            className="drag-region w-5 h-8 flex items-center justify-center text-white/35 hover:text-white/70 cursor-grab active:cursor-grabbing transition-colors shrink-0"
            title="Drag Floating Dock"
          >
            <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>

          <button
            type="button"
            onClick={handleRecordClick}
            title={selectedSource ? 'Start Recording (Ctrl+Shift+R)' : 'Pick a source & Start Recording'}
            className="no-drag group relative w-9 h-9 rounded-full bg-[#EF4444] hover:bg-[#F85149] active:scale-[0.94] flex items-center justify-center ring-1 ring-inset ring-white/20 shadow-[0_1px_2px_rgba(0,0,0,0.35)] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/80"
          >
            <span className="w-3 h-3 rounded-full bg-white shadow-[0_1px_1px_rgba(0,0,0,0.2)] group-hover:scale-105 transition-transform" />
          </button>

          <button
            type="button"
            onClick={() => {
              setActivePopover(null)
              window.electronAPI?.openVisualSourcePicker?.()
            }}
            title={selectedSource ? `Selected: ${sourceLabel}` : 'Choose Window, Screen, or Custom Area'}
            className={`no-drag h-9 px-3 rounded-full border flex items-center gap-2 text-[13px] font-medium tracking-[-0.01em] max-w-[184px] active:scale-[0.98] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              selectedSource
                ? 'bg-[#0A84FF]/18 border-[#3B82F6]/45 text-white hover:bg-[#0A84FF]/24'
                : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/10 text-[#F5F5F7]'
            }`}
          >
            <Monitor
              className={`w-4 h-4 shrink-0 ${selectedSource ? 'text-[#60A5FA]' : 'text-[#E5E5EA]/85'}`}
              strokeWidth={1.75}
            />
            <span className="truncate">{sourceLabel}</span>
          </button>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        {/* Input Toggles Group: Mic, Camera & Countdown Timer */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActivePopover((prev) => (prev === 'audio' ? null : 'audio'))}
            title="Audio & Live Microphones"
            className={`no-drag w-9 h-9 rounded-full border flex items-center justify-center active:scale-[0.96] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              micEnabled || sysAudioEnabled
                ? 'bg-[#0A84FF]/20 border-[#3B82F6]/50 text-[#60A5FA] hover:bg-[#0A84FF]/26'
                : activePopover === 'audio'
                ? 'bg-white/[0.16] border-white/20 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.09] text-[#E5E5EA]/80 hover:text-white'
            }`}
          >
            {micEnabled || sysAudioEnabled ? (
              <Mic className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <MicOff className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setActivePopover((prev) => (prev === 'webcam' ? null : 'webcam'))}
            title="Webcam Overlay"
            className={`no-drag w-9 h-9 rounded-full border flex items-center justify-center active:scale-[0.96] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              webcamEnabled
                ? 'bg-[#0A84FF]/20 border-[#3B82F6]/50 text-[#60A5FA] hover:bg-[#0A84FF]/26'
                : activePopover === 'webcam'
                ? 'bg-white/[0.16] border-white/20 text-white'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.09] text-[#E5E5EA]/80 hover:text-white'
            }`}
          >
            {webcamEnabled ? (
              <Video className="w-4 h-4" strokeWidth={1.75} />
            ) : (
              <VideoOff className="w-4 h-4" strokeWidth={1.75} />
            )}
          </button>

          <button
            type="button"
            onClick={cycleCountdown}
            title={`Countdown Timer: ${countdownOption}s (click to cycle 0 -> 3 -> 5)`}
            className={`no-drag h-9 px-2.5 rounded-full border flex items-center gap-1.5 text-[12.5px] font-mono tabular-nums font-medium active:scale-[0.96] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              countdownOption > 0
                ? 'bg-[#0A84FF]/20 border-[#3B82F6]/50 text-[#60A5FA] hover:bg-[#0A84FF]/26'
                : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.09] text-[#E5E5EA]/80 hover:text-white'
            }`}
          >
            <Timer className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{countdownOption}</span>
          </button>
        </div>

        <div className="h-5 w-px bg-white/10 shrink-0" />

        {/* Secondary / Utility Actions Group: Teleprompter, Home & Close */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setActivePopover(null)
              window.electronAPI?.toggleTeleprompter?.()
            }}
            title="Invisible Teleprompter (Hidden in Screen Capture)"
            className={`no-drag w-8 h-8 rounded-full border flex items-center justify-center active:scale-[0.96] transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              teleprompterOpen
                ? 'bg-[#0A84FF]/20 border-[#3B82F6]/50 text-[#60A5FA]'
                : 'bg-transparent hover:bg-white/[0.10] border-transparent hover:border-white/10 text-[#E5E5EA]/75 hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => {
              setActivePopover(null)
              window.electronAPI?.openStudioLibrary?.()
            }}
            title={`Open ${APP_NAME} Studio & Recent Recordings Library`}
            className="no-drag w-8 h-8 rounded-full bg-transparent hover:bg-white/[0.10] active:scale-[0.96] border border-transparent hover:border-white/10 text-[#E5E5EA]/75 hover:text-white flex items-center justify-center transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
          >
            <Home className="w-4 h-4" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => window.electronAPI?.closeDock?.()}
            title={`Close ${APP_NAME}`}
            className="no-drag w-8 h-8 rounded-full bg-transparent hover:bg-[#EF4444]/18 active:scale-[0.96] border border-transparent hover:border-[#EF4444]/40 text-[#E5E5EA]/70 hover:text-[#F87171] flex items-center justify-center transition-all shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400/70"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </motion.div>
    </div>
  )
}
