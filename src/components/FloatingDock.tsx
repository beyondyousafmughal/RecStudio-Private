import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  ChevronUp,
  EyeOff,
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
type WebcamPodSize = 'sm' | 'md' | 'lg'

const HUD_POD_SIZE_KEY = 'recstudio_hud_webcam_size_v1'
const POD_SIZE_PX: Record<WebcamPodSize, number> = { sm: 58, md: 88, lg: 124 }
const POD_SIZE_ORDER: WebcamPodSize[] = ['sm', 'md', 'lg']
const POD_SIZE_LABELS: Array<{ id: WebcamPodSize; label: string }> = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
]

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
    webcamStream,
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

  // Webcam pod & popover live preview state (single shared stream to prevent camera conflicts)
  const [cams, setCams] = useState<CamEntry[]>([])
  const [camPreviewReady, setCamPreviewReady] = useState(false)
  const [camPreviewError, setCamPreviewError] = useState<string | null>(null)
  const podVideoRef = useRef<HTMLVideoElement | null>(null)
  const camPreviewVideoRef = useRef<HTMLVideoElement | null>(null)
  const camPreviewStreamRef = useRef<MediaStream | null>(null)
  const camPreviewDeviceRef = useRef<string | null>(null)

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
  const [hudHidden, setHudHidden] = useState(false)
  const [podSize, setPodSize] = useState<WebcamPodSize>(() => {
    try {
      const saved = localStorage.getItem(HUD_POD_SIZE_KEY)
      if (saved === 'md' || saved === 'lg' || saved === 'sm') return saved
    } catch {
      // ignore
    }
    return 'sm'
  })
  const lastPodWheelAtRef = useRef(0)
  const podPx = POD_SIZE_PX[podSize]

  const applyPodSize = useCallback((next: WebcamPodSize) => {
    setPodSize(next)
    try {
      localStorage.setItem(HUD_POD_SIZE_KEY, next)
    } catch {
      // ignore
    }
    window.electronAPI?.setHudWebcamSize?.(next)?.catch?.(() => {})
  }, [])

  const handlePodWheel = useCallback(
    (e: React.WheelEvent) => {
      const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (Math.abs(delta) < 4) return
      const now = performance.now()
      if (now - lastPodWheelAtRef.current < 120) return
      lastPodWheelAtRef.current = now
      const idx = POD_SIZE_ORDER.indexOf(podSize)
      const nextIdx = delta < 0
        ? Math.min(POD_SIZE_ORDER.length - 1, idx + 1)
        : Math.max(0, idx - 1)
      if (nextIdx !== idx) {
        applyPodSize(POD_SIZE_ORDER[nextIdx])
      }
    },
    [podSize, applyPodSize]
  )

  const [recordingPodReady, setRecordingPodReady] = useState(false)
  const recordingPodVideoRef = useRef<HTMLVideoElement | null>(null)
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

  // Sync Stealth HUD hidden state (Alt+H / Tray / EyeOff) & bind live recording webcam stream
  useEffect(() => {
    window.electronAPI?.getHudHidden?.().then((s) => setHudHidden(Boolean(s?.hidden))).catch(() => {})
    window.electronAPI?.setHudWebcamSize?.(podSize)?.catch?.(() => {})
    const offHidden = window.electronAPI?.onHudHiddenState?.((p) => {
      setHudHidden(Boolean(p.hidden))
    })
    const offSize = window.electronAPI?.onHudWebcamSize?.((p) => {
      if (p?.size === 'sm' || p?.size === 'md' || p?.size === 'lg') {
        setPodSize(p.size)
      }
    })
    return () => {
      offHidden?.()
      offSize?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (state === 'idle') {
      setHudHidden(false)
      setRecordingPodReady(false)
      if (recordingPodVideoRef.current) {
        recordingPodVideoRef.current.srcObject = null
      }
    }
  }, [state])

  useEffect(() => {
    if (hudHidden && state === 'recording') {
      isPointerDownRef.current = false
      lastIgnoreMouseRef.current = true
      window.electronAPI?.setDockIgnoreMouse?.(true)
    }
  }, [hudHidden, state])

  useEffect(() => {
    const el = recordingPodVideoRef.current
    if (!el) return
    if (state !== 'idle' && webcamActive && webcamStream && !hudHidden) {
      if (el.srcObject !== webcamStream) {
        setRecordingPodReady(false)
        el.srcObject = webcamStream
      }
      el.play().catch(() => {})
    } else if (el.srcObject) {
      el.srcObject = null
      setRecordingPodReady(false)
    }
  }, [webcamStream, webcamActive, state, hudHidden])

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

  const stopCamPreview = useCallback((): boolean => {
    const hadStream = Boolean(camPreviewStreamRef.current)
    setCamPreviewReady(false)
    camPreviewDeviceRef.current = null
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
    if (podVideoRef.current) {
      podVideoRef.current.srcObject = null
    }
    if (camPreviewVideoRef.current) {
      camPreviewVideoRef.current.srcObject = null
    }
    return hadStream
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

  // Sync shared webcam preview stream into the popover video element whenever popover opens
  useEffect(() => {
    if (activePopover !== 'webcam' || !webcamEnabled) return
    const stream = camPreviewStreamRef.current
    const el = camPreviewVideoRef.current
    if (stream && el && el.srcObject !== stream) {
      el.srcObject = stream
      el.play().catch(() => {})
    }
  }, [activePopover, webcamEnabled, camPreviewReady])

  // Webcam Pod & Popover live preview lifecycle (only streams when camera is toggled ON & idle)
  useEffect(() => {
    const needsCamPreview = webcamEnabled && state === 'idle' && countdownRemaining === null
    const needsEnumOnly = activePopover === 'webcam' && state === 'idle' && countdownRemaining === null
    if (!needsCamPreview && !needsEnumOnly) {
      stopCamPreview()
      return
    }

    let cancelled = false
    let deferTimer: ReturnType<typeof setTimeout> | null = null

    async function syncWebcamPodAndPopover() {
      try {
        let entries = cams
        if (entries.length === 0 || activePopover === 'webcam') {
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

          entries = videoInputs.map((d, i) => ({
            deviceId: d.deviceId,
            label: d.label || `Camera ${i + 1}`,
          }))
          setCams(entries)
        }

        if (!webcamEnabled) {
          setCamPreviewError(null)
          stopCamPreview()
          return
        }

        const targetId = webcamDeviceId || entries[0]?.deviceId || ''
        if (!targetId) {
          setCamPreviewError('No camera detected')
          stopCamPreview()
          return
        }

        // Reuse existing live stream if same device is already active (zero flicker on popover toggle)
        const existingStream = camPreviewStreamRef.current
        const hasLiveTrack = Boolean(existingStream?.getVideoTracks().some((t) => t.readyState === 'live'))
        if (existingStream && hasLiveTrack && camPreviewDeviceRef.current === targetId) {
          if (podVideoRef.current && podVideoRef.current.srcObject !== existingStream) {
            podVideoRef.current.srcObject = existingStream
            podVideoRef.current.play().catch(() => {})
          }
          if (camPreviewVideoRef.current && camPreviewVideoRef.current.srcObject !== existingStream) {
            camPreviewVideoRef.current.srcObject = existingStream
            camPreviewVideoRef.current.play().catch(() => {})
          }
          return
        }

        setCamPreviewError(null)
        stopCamPreview()
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: targetId }, width: { ideal: 480 }, height: { ideal: 360 } },
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        camPreviewStreamRef.current = stream
        camPreviewDeviceRef.current = targetId
        if (podVideoRef.current) {
          podVideoRef.current.srcObject = stream
          podVideoRef.current.play().catch(() => {})
        }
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
      if (!cancelled) syncWebcamPodAndPopover()
    }, 60)

    return () => {
      cancelled = true
      if (deferTimer) clearTimeout(deferTimer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePopover, webcamEnabled, webcamDeviceId, state, countdownRemaining, stopCamPreview])

  // Ensure preview camera tracks are released on unmount
  useEffect(() => {
    return () => {
      stopCamPreview()
    }
  }, [stopCamPreview])

  const beginCaptureNow = useCallback(
    async (src: DesktopSource, crop: PickerCropRect | null) => {
      stopAllMeterResources()
      const hadCamStream = stopCamPreview()
      setActivePopover(null)
      if (hadCamStream) {
        await new Promise((resolve) => setTimeout(resolve, 90))
      }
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
  const startInFlightRef = useRef(false)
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
    if (countdownRemaining !== null || startInFlightRef.current) return
    startInFlightRef.current = true

    try {
      const targetSource = selectedSource
      const targetCrop = selectedCrop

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
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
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
          beginCaptureNow(targetSource, targetCrop)
        } else {
          setCountdownRemaining(left)
        }
      }, 1000)
    } finally {
      startInFlightRef.current = false
    }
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
    startInFlightRef.current = false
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

  // ── Recording / Saving HUD State (Dual-Island Split + Webcam Studio Pod) ──
  if (state === 'recording' || state === 'saving') {
    if (state === 'recording' && hudHidden) {
      return (
        <div className="studio-light-root h-screen w-screen flex items-end justify-end pb-3 pr-3 bg-transparent">
          <button
            type="button"
            data-dock-interactive="true"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              window.electronAPI?.setHudHidden?.(false)
            }}
            title={window.electronAPI?.platform === 'darwin' ? 'Show controls (⌥H)' : 'Show controls (Alt+H)'}
            aria-label={window.electronAPI?.platform === 'darwin' ? 'Show controls (⌥H)' : 'Show controls (Alt+H)'}
            className="no-drag hud-peek-dot w-[28px] h-[28px] rounded-full flex items-center justify-center active:scale-95 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isPaused ? 'bg-[#F59E0B]' : 'bg-[#EF4444] animate-pulse-rec'
              }`}
            />
          </button>
        </div>
      )
    }

    return (
      <div
        className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-10 px-6 bg-transparent"
        style={{ paddingBottom: podSize === 'lg' ? 44 : podSize === 'md' ? 30 : 24 }}
      >
        {warning && (
          <div
            data-dock-interactive="true"
            className="no-drag mb-2.5 px-3 py-1 rounded-[9px] hud-studio-capsule !border-[#F59E0B]/45 text-[11px] text-[#FCD34D] flex items-center gap-2 max-w-[560px]"
          >
            <span className="truncate">{warning}</span>
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                clearWarning()
              }}
              aria-label="Dismiss warning"
              className="text-[#FCD34D] hover:text-white shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-[12px]">
          {/* Left Main Module: Fused Webcam Pod + Recording Control Wing */}
          <motion.div
            data-dock-interactive="true"
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="relative flex items-center"
          >
            {/* Circular Webcam Studio Pod (keeps live video preview during recording + S/M/L resize) */}
            <div
              data-dock-interactive="true"
              onWheel={handlePodWheel}
              style={{ width: podPx, height: podPx }}
              className={`group/pod relative z-20 -mr-[16px] rounded-full p-[2.5px] shrink-0 transition-[width,height] duration-200 ease-out hud-webcam-pod ${
                webcamActive ? 'is-active' : ''
              }`}
            >
              {/* Hover S | M | L Size Pill */}
              <div
                data-dock-interactive="true"
                className="no-drag absolute -top-[28px] left-1/2 -translate-x-1/2 z-40 pb-1.5 opacity-0 pointer-events-none group-hover/pod:opacity-100 group-hover/pod:pointer-events-auto transition-opacity duration-150"
              >
                <div className="hud-pod-size-pill rounded-full p-0.5 flex items-center gap-0.5">
                  {POD_SIZE_LABELS.map((sz) => {
                    const active = podSize === sz.id
                    return (
                      <button
                        key={sz.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.stopPropagation()
                          e.currentTarget.blur()
                          applyPodSize(sz.id)
                        }}
                        title={`Webcam Pod ${sz.label} (${POD_SIZE_PX[sz.id]}px) · Or scroll wheel`}
                        className={`no-drag w-[18px] h-[16px] rounded-full text-[9.5px] font-mono font-semibold flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                          active
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                            : 'hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {sz.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  if (webcamActive && !isNormalMode && state === 'recording') {
                    toggleFullCam()
                  }
                }}
                disabled={!webcamActive || isNormalMode || state === 'saving'}
                title={
                  webcamActive
                    ? isNormalMode
                      ? 'Camera recording active (Scroll to resize S/M/L)'
                      : 'Toggle Full-Screen Camera (Alt+C · Scroll to resize S/M/L)'
                    : 'Camera Off (Scroll to resize S/M/L)'
                }
                className={`no-drag w-full h-full rounded-full overflow-hidden hud-webcam-pod-ring hud-webcam-pod-lens flex items-center justify-center relative disabled:cursor-default focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                  webcamActive && state === 'recording'
                    ? isFullCam
                      ? '!border-[#EF4444]'
                      : '!border-[var(--accent)]'
                    : ''
                }`}
              >
                {webcamActive && webcamStream ? (
                  <>
                    <video
                      ref={recordingPodVideoRef}
                      autoPlay
                      muted
                      playsInline
                      onLoadedData={() => setRecordingPodReady(true)}
                      className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-150 ${
                        recordingPodReady ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                    {!recordingPodReady && (
                      <Video
                        className="absolute w-[18px] h-[18px] text-[var(--accent-text)]"
                        strokeWidth={1.8}
                      />
                    )}
                  </>
                ) : webcamActive ? (
                  <Video
                    className={`w-[18px] h-[18px] ${
                      isFullCam ? 'text-[var(--accent)]' : 'text-[var(--accent-text)]'
                    }`}
                    strokeWidth={1.8}
                  />
                ) : (
                  <VideoOff className="w-[18px] h-[18px]" strokeWidth={1.65} />
                )}
              </button>
              <span
                className={`pointer-events-none absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full hud-webcam-pod-dot ${
                  webcamActive
                    ? state === 'recording' && !isPaused
                      ? 'bg-[#EF4444] animate-pulse-rec'
                      : 'bg-[var(--accent)]'
                    : 'bg-[#52525B]'
                }`}
              />
            </div>

            {/* Active Recording Control Wing */}
            <div className="relative z-10 h-[46px] pl-[24px] pr-2.5 rounded-r-[14px] rounded-l-[10px] hud-studio-capsule drag-region flex items-center gap-2">
              <div
                className="drag-region w-3.5 h-7 flex items-center justify-center opacity-45 hover:opacity-85 cursor-grab active:cursor-grabbing transition-opacity shrink-0"
                title="Drag HUD"
              >
                <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
              </div>

              <div className="flex items-center gap-2 no-drag pr-0.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    state === 'saving'
                      ? 'bg-[var(--accent)] animate-pulse'
                      : isPaused
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#EF4444] animate-pulse-rec'
                  }`}
                />
                <span className="font-mono text-[13px] font-semibold tabular-nums tracking-tight min-w-[46px]">
                  {state === 'saving' ? 'Saving…' : formatTimer(elapsed)}
                </span>
              </div>

              <div className="hud-divider h-5 w-px bg-white/[0.08] shrink-0" />

              {/* Live Segmented VU Meter */}
              <div
                className="flex items-center gap-1.5 no-drag"
                title={micActive ? 'Mic live' : micEnabled ? 'Mic unavailable' : 'Mic muted'}
              >
                {micActive ? (
                  <Mic className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" strokeWidth={1.75} />
                ) : (
                  <MicOff className="w-3.5 h-3.5 text-[#8E929B] shrink-0" strokeWidth={1.75} />
                )}
                <div className="flex items-end gap-[2px] h-3.5 w-9 justify-center">
                  {levels.map((lvl, idx) => {
                    const isLit = micActive && !isPaused && state === 'recording' && lvl > (idx + 1) * 0.1
                    const barColor = !isLit
                      ? 'bg-white/[0.14]'
                      : idx >= 7
                      ? 'bg-[#EF4444]'
                      : idx >= 5
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#34D399]'
                    return (
                      <div
                        key={idx}
                        className={`w-[2.5px] rounded-[1px] transition-colors duration-75 ${barColor}`}
                        style={{ height: `${42 + idx * 8}%` }}
                      />
                    )
                  })}
                </div>
              </div>

              <div className="hud-divider h-5 w-px bg-white/[0.08] shrink-0" />

              <div className="flex items-center gap-1.5 no-drag">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    togglePause()
                  }}
                  disabled={state === 'saving'}
                  title={isPaused ? 'Resume recording' : 'Pause recording'}
                  className="hud-control-btn h-[32px] px-2.5 text-[12px] font-medium flex items-center gap-1.5 active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                >
                  {isPaused ? (
                    <>
                      <Play className="w-3 h-3 text-[#34D399] fill-[#34D399]" strokeWidth={1.75} />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3 h-3 text-[#F59E0B]" strokeWidth={1.75} />
                      <span>Pause</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur()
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
                  className={`h-[32px] px-2 text-[12px] font-medium flex items-center gap-1 active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                    markerFlash ? 'hud-control-btn-active' : 'hud-control-btn'
                  }`}
                >
                  <Flag className="w-3 h-3" strokeWidth={1.75} />
                  <span>M</span>
                  {markerCount > 0 && (
                    <span className="font-mono tabular-nums text-[10px] px-1 rounded-[4px] bg-white/10">
                      {markerCount}
                    </span>
                  )}
                </button>

                {!isNormalMode && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      window.electronAPI?.toggleAnnotation?.()
                    }}
                    disabled={state === 'saving'}
                    title="Live Screen Laser Pen (Ctrl+D)"
                    className={`h-[32px] w-[32px] flex items-center justify-center active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      annotateActive ? 'hud-control-btn-active' : 'hud-control-btn'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>
                )}

                {webcamActive && !isNormalMode && (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      toggleFullCam()
                    }}
                    disabled={state === 'saving'}
                    title="Toggle Full-Screen Camera (Alt+C)"
                    className={`h-[32px] px-2 text-[12px] font-medium flex items-center gap-1 active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      isFullCam ? 'hud-control-btn-active' : 'hud-control-btn'
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Full Cam</span>
                  </button>
                )}

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    handleStopAndOpenEditor()
                  }}
                  disabled={state === 'saving'}
                  title="Stop Recording & Open in Editor"
                  className="keep-white-text h-[32px] px-3 rounded-[9px] bg-[#EF4444] hover:bg-[#F05252] disabled:opacity-50 text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-[0_2px_10px_rgba(239,68,68,0.30)] active:scale-95 transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                >
                  <Square className="w-3 h-3 fill-white" strokeWidth={1.75} />
                  <span>Stop</span>
                </button>
              </div>
            </div>
          </motion.div>

          {/* Right Detached Utility Island */}
          <motion.div
            data-dock-interactive="true"
            initial={{ scale: 0.96, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="h-[46px] px-2 rounded-[14px] hud-studio-capsule drag-region flex items-center gap-1.5"
          >
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                window.electronAPI?.toggleTeleprompter?.()
              }}
              disabled={state === 'saving'}
              title="Toggle Invisible Teleprompter"
              className={`no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                teleprompterOpen ? 'is-active' : ''
              }`}
            >
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                window.electronAPI?.setHudHidden?.(true)
              }}
              disabled={state === 'saving'}
              title={window.electronAPI?.platform === 'darwin' ? 'Hide bar (⌥H)' : 'Hide bar (Alt+H)'}
              className="no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] disabled:opacity-40 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
            >
              <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </motion.div>
        </div>
      </div>
    )
  }

  // ── Countdown Pill ───────────────────────────────────────────────────────────
  if (countdownRemaining !== null) {
    return (
      <div
        className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-10 px-6 bg-transparent"
        style={{ paddingBottom: podSize === 'lg' ? 44 : podSize === 'md' ? 30 : 24 }}
      >
        <motion.div
          data-dock-interactive="true"
          initial={{ scale: 0.96, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{ transformOrigin: 'bottom center' }}
          className="h-[46px] px-3 rounded-[14px] hud-studio-capsule flex items-center gap-3"
        >
          <span className="w-6 h-6 rounded-full bg-[#EF4444]/20 border border-[#EF4444]/55 text-[#EF4444] font-mono tabular-nums text-[12.5px] font-bold flex items-center justify-center animate-pulse">
            {countdownRemaining}
          </span>
          <span className="text-[13px] font-medium opacity-90">
            Recording starts in {countdownRemaining}s…
          </span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              handleCancelCountdown()
            }}
            className="no-drag hud-control-btn h-[28px] px-2.5 text-[12px] font-medium active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            Cancel
          </button>
        </motion.div>
      </div>
    )
  }

  // ── Launcher Dock Capsule + Upward Bento Popovers ────────────────────────────
  return (
    <div
      className="studio-light-root h-screen w-screen flex flex-col justify-end items-center pt-10 px-6 bg-transparent"
      style={{ paddingBottom: podSize === 'lg' ? 44 : podSize === 'md' ? 30 : 24 }}
    >
      <AnimatePresence mode="wait">
        {activePopover === 'audio' && (
          <motion.div
            key="audio-popover"
            data-dock-interactive="true"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="no-drag mb-2.5 w-[336px] mac-menu p-2 text-[#F4F4F6]"
          >
            <div className="flex items-center justify-between px-2 py-1.5 rounded-[7px] bg-[#181A1F] border border-white/[0.06] mb-1.5">
              <div className="flex items-center gap-2">
                <Volume2
                  className={`w-3.5 h-3.5 ${sysAudioEnabled ? 'text-white' : 'text-[#8E929B]'}`}
                  strokeWidth={1.65}
                />
                <span className="text-[13px] font-medium text-[#F4F4F6]">Computer Audio</span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={sysAudioEnabled}
                onClick={() => setSysAudioEnabled((v) => !v)}
                className="toggle"
              >
                <span className={`toggle-thumb ${sysAudioEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>

            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D] px-2 py-1">
              Microphone
            </div>

            <button
              type="button"
              onClick={() => setMicEnabled(false)}
              className={`mac-menu-item mb-0.5 ${!micEnabled ? 'is-focused' : ''}`}
            >
              <span className="flex items-center gap-2">
                <MicOff className="w-3.5 h-3.5 opacity-80" strokeWidth={1.6} />
                <span>None (Turn Off Microphone)</span>
              </span>
              {!micEnabled && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
            </button>

            <div className="space-y-0.5 max-h-[180px] overflow-y-auto pr-0.5">
              {mics.length === 0 ? (
                <div className="px-2 py-1.5 text-[12px] text-[#98989D]">
                  No microphone inputs detected
                </div>
              ) : (
                mics.map((dev) => {
                  const isSelected =
                    micEnabled && (micDeviceId === dev.deviceId || (!micDeviceId && dev === mics[0]))
                  const level = micMeterMap[dev.deviceId] ?? 0
                  return (
                    <button
                      type="button"
                      key={dev.deviceId}
                      onClick={() => {
                        setMicDeviceId(dev.deviceId)
                        setMicEnabled(true)
                      }}
                      className={`mac-menu-item ${isSelected ? 'is-focused' : ''}`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <Mic className="w-3.5 h-3.5 shrink-0 opacity-85" strokeWidth={1.6} />
                        <span className="text-[12.5px] truncate">{dev.label}</span>
                      </div>

                      <div className="flex items-end gap-[2px] h-3 shrink-0">
                        {Array.from({ length: 6 }).map((_, idx) => {
                          const lit = level > (idx + 1) * 0.14
                          return (
                            <span
                              key={idx}
                                className={`w-[2px] rounded-[1px] ${
                                !lit
                                  ? 'bg-white/20'
                                  : idx >= 5
                                  ? 'bg-[#FF3B4E]'
                                  : idx >= 4
                                  ? 'bg-[#F59E0B]'
                                  : isSelected
                                  ? 'bg-white'
                                  : 'bg-[#34D399]'
                              }`}
                              style={{ height: `${45 + idx * 10}%` }}
                            />
                          )
                        })}
                      </div>

                      {isSelected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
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
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
            style={{ transformOrigin: 'bottom center' }}
            className="no-drag mb-2.5 w-[316px] mac-menu p-2 text-[#F5F5F7] space-y-1.5"
          >
            {webcamEnabled ? (
              <div className="w-full h-[132px] rounded-[6px] bg-[#141414] border border-white/[0.08] overflow-hidden relative flex items-center justify-center">
                <video
                  ref={camPreviewVideoRef}
                  muted
                  playsInline
                  onLoadedData={() => setCamPreviewReady(true)}
                  className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
                    camPreviewReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                {!camPreviewReady && (
                  <span className="absolute px-3 text-center text-[11px] text-[#98989D]">
                    {camPreviewError
                      ? `Camera unavailable (${camPreviewError})`
                      : cams.length === 0
                      ? 'No camera detected'
                      : 'Starting camera…'}
                  </span>
                )}
              </div>
            ) : (
              <div className="w-full h-9 rounded-[6px] bg-white/[0.04] border border-white/[0.06] flex items-center justify-center gap-2 text-[12px] text-[#98989D]">
                <VideoOff className="w-3.5 h-3.5" strokeWidth={1.6} />
                <span>Camera Off</span>
              </div>
            )}

            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D] px-2 pt-0.5">
              Camera
            </div>

            <button
              type="button"
              onClick={() => setWebcamEnabled(false)}
              className={`mac-menu-item ${!webcamEnabled ? 'is-focused' : ''}`}
            >
              <span className="flex items-center gap-2">
                <VideoOff className="w-3.5 h-3.5 opacity-80" strokeWidth={1.6} />
                <span>None (Turn Off Webcam)</span>
              </span>
              {!webcamEnabled && <Check className="w-3.5 h-3.5" strokeWidth={2} />}
            </button>

            <div className="space-y-0.5 max-h-[160px] overflow-y-auto pr-0.5">
              {cams.map((cam) => {
                const isSelected =
                  webcamEnabled &&
                  (webcamDeviceId === cam.deviceId || (!webcamDeviceId && cam === cams[0]))
                return (
                  <button
                    type="button"
                    key={cam.deviceId}
                    onClick={() => {
                      setWebcamDeviceId(cam.deviceId)
                      setWebcamEnabled(true)
                    }}
                    className={`mac-menu-item ${isSelected ? 'is-focused' : ''}`}
                  >
                    <span className="flex items-center gap-2 min-w-0 flex-1 truncate">
                      <Video className="w-3.5 h-3.5 shrink-0 opacity-85" strokeWidth={1.6} />
                      <span className="truncate">{cam.label}</span>
                    </span>
                    {isSelected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />}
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
          className="no-drag mb-2.5 px-3 py-1 rounded-[9px] hud-studio-capsule !border-[#F59E0B]/45 text-[11px] text-[#FFD60A] flex items-center gap-2 max-w-[560px]"
        >
          <span className="truncate">{warning}</span>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              clearWarning()
            }}
            aria-label="Dismiss warning"
            className="text-[#FFD60A] hover:text-white shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Dual-Island Split Floating Dock + Webcam Studio Pod */}
      <div className="flex items-center gap-[12px]">
        {/* Left Main Module: Fused Circular Webcam Pod + Recording Control Wing */}
        <motion.div
          data-dock-interactive="true"
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{ transformOrigin: 'bottom center' }}
          className="relative flex items-center"
        >
          {/* Circular Webcam Studio Pod (Far Left, fused smoothly into the Wing + S/M/L resize) */}
          <div
            data-dock-interactive="true"
            onWheel={handlePodWheel}
            style={{ width: podPx, height: podPx }}
            className={`group/pod relative z-20 -mr-[16px] rounded-full p-[2.5px] shrink-0 transition-[width,height] duration-200 ease-out hud-webcam-pod ${
              webcamEnabled ? 'is-active' : ''
            }`}
          >
            {/* Hover S | M | L Size Pill */}
            <div
              data-dock-interactive="true"
              className="no-drag absolute -top-[28px] left-1/2 -translate-x-1/2 z-40 pb-1.5 opacity-0 pointer-events-none group-hover/pod:opacity-100 group-hover/pod:pointer-events-auto transition-opacity duration-150"
            >
              <div className="hud-pod-size-pill rounded-full p-0.5 flex items-center gap-0.5">
                {POD_SIZE_LABELS.map((sz) => {
                  const active = podSize === sz.id
                  return (
                    <button
                      key={sz.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation()
                        e.currentTarget.blur()
                        applyPodSize(sz.id)
                      }}
                      title={`Webcam Pod ${sz.label} (${POD_SIZE_PX[sz.id]}px) · Or scroll wheel`}
                      className={`no-drag w-[18px] h-[16px] rounded-full text-[9.5px] font-mono font-semibold flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                          : 'hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {sz.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                setWebcamEnabled((v) => !v)
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                setActivePopover((prev) => (prev === 'webcam' ? null : 'webcam'))
              }}
              title={
                webcamEnabled
                  ? 'Camera On (Click to turn off · Scroll to resize S/M/L)'
                  : 'Camera Off (Click to enable live webcam pod · Scroll to resize S/M/L)'
              }
              className="no-drag w-full h-full rounded-full overflow-hidden hud-webcam-pod-ring hud-webcam-pod-lens relative flex items-center justify-center active:scale-[0.96] transition-transform focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
            >
              {webcamEnabled ? (
                <>
                  <video
                    ref={podVideoRef}
                    autoPlay
                    muted
                    playsInline
                    onLoadedData={() => setCamPreviewReady(true)}
                    className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-200 ${
                      camPreviewReady ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  {!camPreviewReady && (
                    <Video
                      className="absolute w-[19px] h-[19px] text-[var(--accent-text)]"
                      strokeWidth={1.75}
                    />
                  )}
                </>
              ) : (
                <VideoOff className="w-[19px] h-[19px]" strokeWidth={1.65} />
              )}
            </button>

            {/* Camera Active Status Dot */}
            <span
              className={`pointer-events-none absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full hud-webcam-pod-dot ${
                webcamEnabled ? 'bg-[var(--accent)]' : 'bg-[#52525B]'
              }`}
            />

            {/* Mini Camera Device Selector Trigger */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation()
                e.currentTarget.blur()
                setActivePopover((prev) => (prev === 'webcam' ? null : 'webcam'))
              }}
              title="Choose Camera Device"
              aria-label="Choose Camera Device"
              className={`no-drag absolute top-0 -right-1 z-30 w-[18px] h-[18px] rounded-full flex items-center justify-center border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                activePopover === 'webcam'
                  ? 'bg-[var(--accent)] border-white/40 text-[var(--accent-fg)]'
                  : 'bg-[#1B1E26] border-white/20 text-[#D4D7DF] hover:bg-[#262A36] hover:text-white'
              }`}
            >
              <ChevronUp className="w-2.5 h-2.5" strokeWidth={2.2} />
            </button>
          </div>

          {/* Main Recording Control Wing */}
          <div className="relative z-10 h-[46px] pl-[24px] pr-2.5 rounded-r-[14px] rounded-l-[10px] hud-studio-capsule drag-region flex items-center gap-1.5">
            <div
              data-dock-interactive="true"
              className="drag-region w-3.5 h-7 flex items-center justify-center opacity-40 hover:opacity-80 cursor-grab active:cursor-grabbing transition-opacity shrink-0"
              title="Drag Floating Bar"
            >
              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>

            {/* Crisp Crimson REC Trigger */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                handleRecordClick()
              }}
              title={selectedSource ? 'Start Recording (Ctrl+Shift+R)' : 'Pick a source & Start Recording'}
              className="no-drag keep-white-text h-[32px] px-3 rounded-[9px] bg-[#EF4444] hover:bg-[#F05252] text-white text-[12px] font-semibold tracking-[0.03em] flex items-center gap-1.5 active:scale-95 transition-all duration-150 shrink-0 shadow-[0_2px_10px_rgba(239,68,68,0.32)] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
            >
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>REC</span>
            </button>

            {/* Pick Source Pill */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                setActivePopover(null)
                window.electronAPI?.openVisualSourcePicker?.()
              }}
              title={selectedSource ? `Selected: ${sourceLabel}` : 'Choose Window, Screen, or Custom Area'}
              className={`no-drag h-[32px] px-2.5 rounded-[9px] flex items-center gap-1.5 text-[12.5px] font-medium max-w-[172px] active:scale-[0.97] shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                selectedSource ? 'hud-control-btn-active' : 'hud-control-btn'
              }`}
            >
              <Monitor className="w-3.5 h-3.5 shrink-0" strokeWidth={1.7} />
              <span className="truncate">{sourceLabel}</span>
              {selectedSource && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#30D158] shrink-0" />
              )}
            </button>

            <div className="hud-divider h-5 w-px bg-white/[0.08] mx-0.5 shrink-0" />

            {/* Mic / Audio Toggle Pill */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                setActivePopover((prev) => (prev === 'audio' ? null : 'audio'))
              }}
              title="Audio & Live Microphones"
              className={`no-drag relative w-[32px] h-[32px] rounded-[9px] flex items-center justify-center active:scale-[0.96] shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                micEnabled || sysAudioEnabled || activePopover === 'audio'
                  ? 'hud-control-btn-active'
                  : 'hud-control-btn'
              }`}
            >
              {micEnabled || sysAudioEnabled ? (
                <Mic className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <MicOff className="w-3.5 h-3.5" strokeWidth={1.7} />
              )}
              {(micEnabled || sysAudioEnabled) && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#30D158]" />
              )}
            </button>

            {/* Countdown Timer Pill (0s Default) */}
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                cycleCountdown()
              }}
              title={`Countdown Timer: ${countdownOption}s (click to cycle 0s -> 3s -> 5s)`}
              className={`no-drag h-[32px] px-2.5 rounded-[9px] flex items-center gap-1.5 text-[12px] font-mono tabular-nums font-medium active:scale-[0.96] shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                countdownOption > 0 ? 'hud-control-btn-active' : 'hud-control-btn'
              }`}
            >
              <Timer className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span>{countdownOption}s</span>
            </button>
          </div>
        </motion.div>

        {/* Right Detached Utility Island (12px transparent gap between islands) */}
        <motion.div
          data-dock-interactive="true"
          initial={{ y: 8, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }}
          style={{ transformOrigin: 'bottom center' }}
          className="h-[46px] px-2 rounded-[14px] hud-studio-capsule drag-region flex items-center gap-1.5"
        >
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              setActivePopover(null)
              window.electronAPI?.toggleTeleprompter?.()
            }}
            title="Notes / Teleprompter (Hidden in Screen Capture)"
            className={`no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
              teleprompterOpen ? 'is-active' : ''
            }`}
          >
            <FileText className="w-3.5 h-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              setActivePopover(null)
              window.electronAPI?.openStudioLibrary?.()
            }}
            title={`Open ${APP_NAME} Library`}
            className="no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            <Home className="w-3.5 h-3.5" strokeWidth={1.7} />
          </button>

          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              window.electronAPI?.closeDock?.()
            }}
            title={`Close ${APP_NAME}`}
            className="no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] hover:!bg-[#EF4444]/18 hover:!text-[#FF5A5F] hover:!border-[#EF4444]/35 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            <X className="w-3.5 h-3.5" strokeWidth={1.7} />
          </button>
        </motion.div>
      </div>
    </div>
  )
}
