import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AppWindow,
  Camera,
  Check,
  ChevronsUpDown,
  Crop,
  Flag,
  Mic,
  MicOff,
  Monitor,
  Pause,
  PenTool,
  PictureInPicture2,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
} from 'lucide-react'
import { useRecorder } from '../hooks/useRecorder'
import { loadStudioPreferences, saveStudioPreferences } from '../utils/libraryStore'

type CaptureTargetMode = 'screen' | 'window' | 'area'
type CaptureMenuKind = 'window' | 'camera' | 'audio' | 'options' | null
type CountdownOption = 0 | 3 | 5

interface MediaEntry {
  deviceId: string
  label: string
}

interface AreaNormRect {
  x: number
  y: number
  w: number
  h: number
}

interface CaptureViewProps {
  performanceMode: 'normal' | 'advanced'
  onRecordingSaved: (videoPath: string, eventsPath: string) => void
  onLaunchFloatingDock: () => void
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function SegmentedVuMeter({
  levels,
  active,
}: {
  levels: number[]
  active: boolean
}) {
  const bars = levels.length >= 8 ? levels.slice(0, 8) : [0, 0, 0, 0, 0, 0, 0, 0]
  const peak = Math.max(...bars, 0)
  const litCount = active ? Math.round(Math.min(1, peak * 1.25) * 8) : 0

  return (
    <div
      className="flex items-end gap-[2px] h-3.5 px-1"
      aria-label={active ? 'Microphone audio level meter' : 'Microphone muted'}
    >
      {Array.from({ length: 8 }).map((_, idx) => {
        const barLvl = bars[idx] ?? 0
        const isLit = active && (idx < litCount || barLvl > 0.16)
        const colorClass = !isLit
          ? 'bg-white/[0.14]'
          : idx >= 7
          ? 'bg-[#EF4444]'
          : idx >= 5
          ? 'bg-[#F59E0B]'
          : 'bg-[#34D399]'
        const baseH = 42 + idx * 8
        const liveH = isLit ? Math.min(100, Math.round(baseH + barLvl * 28)) : baseH
        return (
          <span
            key={idx}
            className={`w-[2.5px] rounded-[1px] transition-[height,background-color] duration-75 ${colorClass}`}
            style={{ height: `${liveH}%` }}
          />
        )
      })}
    </div>
  )
}

export default function CaptureView({
  performanceMode,
  onRecordingSaved,
  onLaunchFloatingDock,
}: CaptureViewProps) {
  const isNormalMode = performanceMode === 'normal'
  const {
    state,
    elapsed,
    isPaused,
    markerCount,
    micLevels,
    warning,
    clearWarning,
    startRecording,
    stopRecording,
    togglePause,
    dropMarker,
  } = useRecorder({ fromDock: false })

  const [prefs, setPrefs] = useState(() => loadStudioPreferences())
  const [targetMode, setTargetMode] = useState<CaptureTargetMode>('screen')
  const [sources, setSources] = useState<DesktopSource[]>([])
  const [selectedSourceId, setSelectedSourceId] = useState<string>('')
  const [loadingSources, setLoadingSources] = useState(true)

  const [areaNorm, setAreaNorm] = useState<AreaNormRect>({
    x: 0.16,
    y: 0.14,
    w: 0.68,
    h: 0.70,
  })
  const areaDragRef = useRef<{
    kind: 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
    startX: number
    startY: number
    orig: AreaNormRect
  } | null>(null)
  const areaLiveNormRef = useRef<AreaNormRect>(areaNorm)
  const areaRafRef = useRef<number | null>(null)
  const stageFrameRef = useRef<HTMLDivElement | null>(null)
  const areaBoxRef = useRef<HTMLDivElement | null>(null)
  const areaDimTextRef = useRef<HTMLSpanElement | null>(null)
  const areaScrimTopRef = useRef<HTMLDivElement | null>(null)
  const areaScrimBottomRef = useRef<HTMLDivElement | null>(null)
  const areaScrimLeftRef = useRef<HTMLDivElement | null>(null)
  const areaScrimRightRef = useRef<HTMLDivElement | null>(null)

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
  const [openMenu, setOpenMenu] = useState<CaptureMenuKind>(null)

  const [mics, setMics] = useState<MediaEntry[]>([])
  const [cams, setCams] = useState<MediaEntry[]>([])
  const [idleMicLevels, setIdleMicLevels] = useState<number[]>([0, 0, 0, 0, 0, 0, 0, 0])
  const [camPreviewReady, setCamPreviewReady] = useState(false)

  const menuBarRef = useRef<HTMLDivElement | null>(null)
  const countdownTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const camVideoRef = useRef<HTMLVideoElement | null>(null)
  const camStreamRef = useRef<MediaStream | null>(null)
  const micStreamRef = useRef<MediaStream | null>(null)
  const micCtxRef = useRef<AudioContext | null>(null)
  const micRafRef = useRef<number | null>(null)
  const stopInFlightRef = useRef(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (countdownTimerRef.current) {
        clearInterval(countdownTimerRef.current)
        countdownTimerRef.current = null
      }
      if (areaRafRef.current !== null) {
        cancelAnimationFrame(areaRafRef.current)
        areaRafRef.current = null
      }
    }
  }, [])

  const refreshSources = useCallback(async () => {
    setLoadingSources(true)
    try {
      const list = (await window.electronAPI?.getSources?.()) ?? []
      if (!mountedRef.current) return
      setSources(list)
      setSelectedSourceId((prev) => {
        if (prev && list.some((s) => s.id === prev)) return prev
        const screen = list.find((s) => s.id.startsWith('screen:')) ?? list[0]
        return screen?.id ?? ''
      })
    } catch {
      // ignore source fetch errors
    } finally {
      if (mountedRef.current) setLoadingSources(false)
    }
  }, [])

  const refreshMediaDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices?.enumerateDevices?.()
      if (!list || !mountedRef.current) return
      const audioInputs = list
        .filter((d) => d.kind === 'audioinput')
        .map((d, idx) => ({ deviceId: d.deviceId, label: d.label || `Microphone ${idx + 1}` }))
      const videoInputs = list
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({ deviceId: d.deviceId, label: d.label || `Camera ${idx + 1}` }))
      setMics(audioInputs)
      setCams(videoInputs)
    } catch {
      // ignore enumeration errors
    }
  }, [])

  useEffect(() => {
    refreshSources()
    refreshMediaDevices()
  }, [refreshSources, refreshMediaDevices])

  // Sync visual picker selections back into CaptureView
  useEffect(() => {
    if (!window.electronAPI?.onVisualPickerSelected) return
    return window.electronAPI.onVisualPickerSelected((payload) => {
      setSources((prev) =>
        prev.some((s) => s.id === payload.source.id) ? prev : [payload.source, ...prev]
      )
      setSelectedSourceId(payload.source.id)
      if (payload.cropRect) {
        setTargetMode('area')
        setAreaNorm({
          x: payload.cropRect.normX,
          y: payload.cropRect.normY,
          w: payload.cropRect.normW,
          h: payload.cropRect.normH,
        })
      } else if (payload.source.id.startsWith('window:')) {
        setTargetMode('window')
      } else {
        setTargetMode('screen')
      }
    })
  }, [])

  // Close menus on outside click or Escape
  useEffect(() => {
    if (!openMenu) return
    const onDown = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [openMenu])

  const stopIdleCamPreview = useCallback(() => {
    setCamPreviewReady(false)
    if (camStreamRef.current) {
      camStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
      camStreamRef.current = null
    }
    if (camVideoRef.current) {
      camVideoRef.current.srcObject = null
    }
  }, [])

  const stopIdleMicMeter = useCallback(() => {
    if (micRafRef.current !== null) {
      cancelAnimationFrame(micRafRef.current)
      micRafRef.current = null
    }
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop()
        } catch {
          // ignore
        }
      })
      micStreamRef.current = null
    }
    if (micCtxRef.current) {
      micCtxRef.current.close().catch(() => {})
      micCtxRef.current = null
    }
    setIdleMicLevels([0, 0, 0, 0, 0, 0, 0, 0])
  }, [])

  // Live camera bubble preview ONLY while idle & camera enabled
  useEffect(() => {
    if (!webcamEnabled || state !== 'idle') {
      stopIdleCamPreview()
      return
    }
    let cancelled = false
    async function startCamPreview() {
      try {
        const targetId = webcamDeviceId || cams[0]?.deviceId || ''
        const stream = await navigator.mediaDevices.getUserMedia({
          video: targetId ? { deviceId: { exact: targetId }, width: { ideal: 640 }, height: { ideal: 360 } } : true,
          audio: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        camStreamRef.current = stream
        if (camVideoRef.current) {
          camVideoRef.current.srcObject = stream
          camVideoRef.current.play().catch(() => {})
        }
        refreshMediaDevices()
      } catch {
        stopIdleCamPreview()
      }
    }
    startCamPreview()
    return () => {
      cancelled = true
      stopIdleCamPreview()
    }
  }, [webcamEnabled, webcamDeviceId, state, cams.length, stopIdleCamPreview, refreshMediaDevices])

  // Live mic VU meter ONLY while idle & mic enabled
  useEffect(() => {
    if (!micEnabled || state !== 'idle') {
      stopIdleMicMeter()
      return
    }
    let cancelled = false
    async function startMicMeter() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: micDeviceId
            ? { deviceId: { exact: micDeviceId }, echoCancellation: false, noiseSuppression: false }
            : true,
          video: false,
        })
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop())
          return
        }
        micStreamRef.current = stream
        refreshMediaDevices()

        const ctx = new AudioContext()
        micCtxRef.current = ctx
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {})
        }
        const src = ctx.createMediaStreamSource(stream)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 128
        analyser.smoothingTimeConstant = 0.65
        src.connect(analyser)
        const bins = new Uint8Array(analyser.frequencyBinCount)

        let lastTick = 0
        const sample = () => {
          if (cancelled) return
          const now = performance.now()
          if (lastTick === 0 || now - lastTick >= 66) {
            lastTick = now
            analyser.getByteFrequencyData(bins)
            const next: number[] = []
            const step = Math.max(1, Math.floor(bins.length / 8))
            for (let i = 0; i < 8; i++) {
              let peak = 0
              for (let j = 0; j < step; j++) {
                const idx = Math.min(bins.length - 1, i * step + j)
                if (bins[idx] > peak) peak = bins[idx]
              }
              next.push(Math.min(1, (peak / 255) * 1.45))
            }
            setIdleMicLevels(next)
          }
          micRafRef.current = requestAnimationFrame(sample)
        }
        micRafRef.current = requestAnimationFrame(sample)
      } catch {
        stopIdleMicMeter()
      }
    }
    startMicMeter()
    return () => {
      cancelled = true
      stopIdleMicMeter()
    }
  }, [micEnabled, micDeviceId, state, stopIdleMicMeter, refreshMediaDevices])

  const screenSources = useMemo(
    () => sources.filter((s) => s.id.startsWith('screen:')),
    [sources]
  )
  const windowSources = useMemo(
    () => sources.filter((s) => !s.id.startsWith('screen:')),
    [sources]
  )
  const activeSource = useMemo(() => {
    if (targetMode === 'area' || targetMode === 'screen') {
      const exactScreen = screenSources.find((s) => s.id === selectedSourceId)
      return exactScreen ?? screenSources[0] ?? sources[0] ?? null
    }
    return sources.find((s) => s.id === selectedSourceId) ?? windowSources[0] ?? sources[0] ?? null
  }, [targetMode, screenSources, windowSources, sources, selectedSourceId])

  const beginRecordingNow = useCallback(async () => {
    if (!activeSource) return
    stopIdleCamPreview()
    stopIdleMicMeter()
    setOpenMenu(null)

    const crop: PickerCropRect | null =
      targetMode === 'area'
        ? {
            normX: areaNorm.x,
            normY: areaNorm.y,
            normW: areaNorm.w,
            normH: areaNorm.h,
            pixelW: Math.max(64, Math.round(areaNorm.w * window.screen.width)),
            pixelH: Math.max(64, Math.round(areaNorm.h * window.screen.height)),
          }
        : null

    await startRecording(
      activeSource,
      micEnabled,
      sysAudioEnabled,
      webcamEnabled,
      webcamDeviceId,
      micDeviceId,
      crop
    )
  }, [
    activeSource,
    targetMode,
    areaNorm,
    micEnabled,
    sysAudioEnabled,
    webcamEnabled,
    webcamDeviceId,
    micDeviceId,
    stopIdleCamPreview,
    stopIdleMicMeter,
    startRecording,
  ])

  const handleStopAndOpenEditor = useCallback(async () => {
    if (stopInFlightRef.current) return
    stopInFlightRef.current = true
    try {
      const saved = await stopRecording()
      if (saved) {
        onRecordingSaved(saved.videoPath, saved.eventsPath)
      }
    } finally {
      stopInFlightRef.current = false
    }
  }, [stopRecording, onRecordingSaved])

  // Wire HUD stop command when recording was started inside CaptureView
  useEffect(() => {
    if (state !== 'recording' || !window.electronAPI?.onHudCommand) return
    return window.electronAPI.onHudCommand((cmd) => {
      if (cmd === 'stop') {
        handleStopAndOpenEditor()
      }
    })
  }, [state, handleStopAndOpenEditor])

  const handleRecordTrigger = useCallback(() => {
    if (state === 'recording') {
      handleStopAndOpenEditor()
      return
    }
    if (state === 'saving' || countdownRemaining !== null) return
    if (!activeSource) return

    setOpenMenu(null)
    if (countdownOption === 0) {
      beginRecordingNow()
      return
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
        beginRecordingNow()
      } else {
        setCountdownRemaining(left)
      }
    }, 1000)
  }, [
    state,
    countdownRemaining,
    activeSource,
    countdownOption,
    beginRecordingNow,
    handleStopAndOpenEditor,
  ])

  const handleCancelCountdown = () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
    setCountdownRemaining(null)
  }

  const updateCapturePrefs = (patch: Partial<typeof prefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch }
      saveStudioPreferences(next)
      return next
    })
  }

  // Interactive Area Marquee drag/resize (zero React re-renders during pointermove via rAF)
  const applyStageAreaDom = useCallback((norm: AreaNormRect) => {
    const frame = stageFrameRef.current
    if (!frame) return
    const fw = frame.clientWidth
    const fh = frame.clientHeight
    const px = Math.round(norm.x * fw)
    const py = Math.round(norm.y * fh)
    const pw = Math.max(8, Math.round(norm.w * fw))
    const ph = Math.max(8, Math.round(norm.h * fh))
    const rightX = px + pw
    const bottomY = py + ph

    if (areaBoxRef.current) {
      areaBoxRef.current.style.transform = `translate3d(${px}px, ${py}px, 0)`
      areaBoxRef.current.style.width = `${pw}px`
      areaBoxRef.current.style.height = `${ph}px`
    }
    if (areaDimTextRef.current) {
      const rw = Math.round(norm.w * window.screen.width)
      const rh = Math.round(norm.h * window.screen.height)
      areaDimTextRef.current.textContent = `${rw} × ${rh}`
    }
    if (areaScrimTopRef.current) {
      areaScrimTopRef.current.style.transform = 'translate3d(0px, 0px, 0)'
      areaScrimTopRef.current.style.width = `${fw}px`
      areaScrimTopRef.current.style.height = `${py}px`
    }
    if (areaScrimBottomRef.current) {
      areaScrimBottomRef.current.style.transform = `translate3d(0px, ${bottomY}px, 0)`
      areaScrimBottomRef.current.style.width = `${fw}px`
      areaScrimBottomRef.current.style.height = `${Math.max(0, fh - bottomY)}px`
    }
    if (areaScrimLeftRef.current) {
      areaScrimLeftRef.current.style.transform = `translate3d(0px, ${py}px, 0)`
      areaScrimLeftRef.current.style.width = `${px}px`
      areaScrimLeftRef.current.style.height = `${ph}px`
    }
    if (areaScrimRightRef.current) {
      areaScrimRightRef.current.style.transform = `translate3d(${rightX}px, ${py}px, 0)`
      areaScrimRightRef.current.style.width = `${Math.max(0, fw - rightX)}px`
      areaScrimRightRef.current.style.height = `${ph}px`
    }
  }, [])

  useEffect(() => {
    areaLiveNormRef.current = areaNorm
    if (targetMode !== 'area' || state !== 'idle') return
    applyStageAreaDom(areaNorm)
    const frame = stageFrameRef.current
    if (!frame || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      applyStageAreaDom(areaLiveNormRef.current)
    })
    ro.observe(frame)
    return () => ro.disconnect()
  }, [areaNorm, targetMode, state, applyStageAreaDom])

  const handleAreaPointerMove = (e: React.PointerEvent) => {
    const drag = areaDragRef.current
    const frame = stageFrameRef.current
    if (!drag || !frame) return
    const rect = frame.getBoundingClientRect()
    const dx = (e.clientX - drag.startX) / Math.max(1, rect.width)
    const dy = (e.clientY - drag.startY) / Math.max(1, rect.height)
    const MIN_W = 0.14
    const MIN_H = 0.14

    let next: AreaNormRect
    if (drag.kind === 'move') {
      const nx = Math.max(0, Math.min(1 - drag.orig.w, drag.orig.x + dx))
      const ny = Math.max(0, Math.min(1 - drag.orig.h, drag.orig.y + dy))
      next = { ...drag.orig, x: nx, y: ny }
    } else {
      let { x, y, w, h } = drag.orig
      if (drag.kind === 'nw' || drag.kind === 'w' || drag.kind === 'sw') {
        const nextX = Math.max(0, Math.min(drag.orig.x + drag.orig.w - MIN_W, drag.orig.x + dx))
        w = drag.orig.x + drag.orig.w - nextX
        x = nextX
      }
      if (drag.kind === 'ne' || drag.kind === 'e' || drag.kind === 'se') {
        w = Math.max(MIN_W, Math.min(1 - drag.orig.x, drag.orig.w + dx))
      }
      if (drag.kind === 'nw' || drag.kind === 'n' || drag.kind === 'ne') {
        const nextY = Math.max(0, Math.min(drag.orig.y + drag.orig.h - MIN_H, drag.orig.y + dy))
        h = drag.orig.y + drag.orig.h - nextY
        y = nextY
      }
      if (drag.kind === 'sw' || drag.kind === 's' || drag.kind === 'se') {
        h = Math.max(MIN_H, Math.min(1 - drag.orig.y, drag.orig.h + dy))
      }
      next = { x, y, w, h }
    }

    areaLiveNormRef.current = next
    if (areaRafRef.current === null) {
      areaRafRef.current = requestAnimationFrame(() => {
        areaRafRef.current = null
        applyStageAreaDom(areaLiveNormRef.current)
      })
    }
  }

  const finishAreaDrag = () => {
    if (!areaDragRef.current) return
    areaDragRef.current = null
    if (areaRafRef.current !== null) {
      cancelAnimationFrame(areaRafRef.current)
      areaRafRef.current = null
    }
    setAreaNorm(areaLiveNormRef.current)
  }

  const activeCameraLabel = useMemo(() => {
    if (!webcamEnabled) return 'No Camera'
    const found = cams.find((c) => c.deviceId === webcamDeviceId) ?? cams[0]
    return found?.label ?? 'Camera On'
  }, [webcamEnabled, cams, webcamDeviceId])

  const activeMicLabel = useMemo(() => {
    if (!micEnabled && !sysAudioEnabled) return 'Audio Off'
    if (!micEnabled && sysAudioEnabled) return 'System Audio'
    const found = mics.find((m) => m.deviceId === micDeviceId) ?? mics[0]
    return found?.label ?? 'Built-in Mic'
  }, [micEnabled, sysAudioEnabled, mics, micDeviceId])

  const displayedLevels = state === 'recording' ? micLevels : idleMicLevels
  const areaPixelW = Math.round(areaNorm.w * window.screen.width)
  const areaPixelH = Math.round(areaNorm.h * window.screen.height)

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-transparent text-[#F4F4F5] select-none p-[10px]">
      {/* Clean Studio Viewfinder Stage */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center px-6 py-4 relative overflow-hidden">
        {warning && (
          <div className="mb-3 px-3 py-1.5 rounded-[10px] bento-island bg-[#121316] border border-[#F59E0B]/45 text-[12px] text-[#FCD34D] flex items-center gap-2 z-20">
            <span className="truncate max-w-[460px]">{warning}</span>
            <button
              type="button"
              onClick={clearWarning}
              className="text-[#FCD34D] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Clean Source Preview Stage */}
        <div className="relative w-full max-w-[840px] max-h-[calc(100%-82px)] aspect-video flex items-center justify-center">
          <div
            ref={stageFrameRef}
            onPointerMove={handleAreaPointerMove}
            onPointerUp={finishAreaDrag}
            onPointerCancel={finishAreaDrag}
            className="theme-media-dark relative w-full h-full rounded-[12px] bg-[#0B0C0E] border border-white/[0.08] shadow-[0_20px_50px_rgba(0,0,0,0.52)] overflow-hidden flex items-center justify-center"
          >
            {activeSource?.thumbnail ? (
              <img
                src={activeSource.thumbnail}
                alt={activeSource.name}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-[#8E929B]">
                <Monitor className="w-9 h-9 opacity-50" strokeWidth={1.3} />
                <span className="text-[13px]">
                  {loadingSources ? 'Loading display sources…' : 'No display source selected'}
                </span>
              </div>
            )}

            {/* Subtle Translucent Top-Left Source Pill */}
            {activeSource && (
              <div className="thumb-badge keep-white-text absolute top-3 left-3 px-2.5 py-1 rounded-[8px] bg-black/55 backdrop-blur-md border border-white/[0.08] text-[11.5px] font-medium text-white/90 flex items-center gap-1.5 pointer-events-none">
                <Monitor className="w-3 h-3 text-[#D4D4D8]" strokeWidth={1.75} />
                <span className="truncate max-w-[260px]">{activeSource.name}</span>
                {targetMode === 'area' && (
                  <span className="font-mono tabular-nums text-white/75">
                    · {areaPixelW}×{areaPixelH}
                  </span>
                )}
              </div>
            )}

            {/* Region / Selection Marquee Overlay (60fps GPU Scrim + Electric Blue Frame) */}
            {targetMode === 'area' && state === 'idle' && (
              <>
                <div
                  ref={areaScrimTopRef}
                  className="pointer-events-none absolute top-0 left-0 bg-[#080A0F]/55 will-change-transform"
                />
                <div
                  ref={areaScrimBottomRef}
                  className="pointer-events-none absolute top-0 left-0 bg-[#080A0F]/55 will-change-transform"
                />
                <div
                  ref={areaScrimLeftRef}
                  className="pointer-events-none absolute top-0 left-0 bg-[#080A0F]/55 will-change-transform"
                />
                <div
                  ref={areaScrimRightRef}
                  className="pointer-events-none absolute top-0 left-0 bg-[#080A0F]/55 will-change-transform"
                />
                <div
                  ref={areaBoxRef}
                  onPointerDown={(e) => {
                    e.stopPropagation()
                    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
                    areaDragRef.current = {
                      kind: 'move',
                      startX: e.clientX,
                      startY: e.clientY,
                      orig: areaLiveNormRef.current,
                    }
                  }}
                  style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.12), 0 0 20px var(--accent-glow)' }}
                  className="absolute top-0 left-0 border-2 border-[var(--accent)] bg-[var(--accent-soft)] cursor-move will-change-transform"
                >
                  <div className="keep-white-text absolute -top-7 left-1/2 -translate-x-1/2 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#111319] border border-[var(--accent-border)] whitespace-nowrap pointer-events-none shadow-md">
                    <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                    <span
                      ref={areaDimTextRef}
                      className="font-mono font-semibold tabular-nums text-[10.5px] text-white"
                    >
                      {areaPixelW} × {areaPixelH}
                    </span>
                  </div>

                  {(
                    [
                      { id: 'nw', cls: '-top-[6px] -left-[6px] cursor-nwse-resize' },
                      { id: 'n', cls: '-top-[6px] left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'ne', cls: '-top-[6px] -right-[6px] cursor-nesw-resize' },
                      { id: 'e', cls: 'top-1/2 -translate-y-1/2 -right-[6px] cursor-ew-resize' },
                      { id: 'se', cls: '-bottom-[6px] -right-[6px] cursor-nwse-resize' },
                      { id: 's', cls: '-bottom-[6px] left-1/2 -translate-x-1/2 cursor-ns-resize' },
                      { id: 'sw', cls: '-bottom-[6px] -left-[6px] cursor-nesw-resize' },
                      { id: 'w', cls: 'top-1/2 -translate-y-1/2 -left-[6px] cursor-ew-resize' },
                    ] as const
                  ).map((h) => (
                    <div
                      key={h.id}
                      onPointerDown={(e) => {
                        e.stopPropagation()
                        ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
                        areaDragRef.current = {
                          kind: h.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: areaLiveNormRef.current,
                        }
                      }}
                      className={`absolute w-[10px] h-[10px] rounded-full bg-white border-2 border-[var(--accent)] shadow-sm transition-transform duration-100 hover:scale-125 ${h.cls}`}
                    />
                  ))}
                </div>
              </>
            )}

            {/* Live Rounded Webcam Preview Bubble */}
            {webcamEnabled && state === 'idle' && (
              <div className="absolute bottom-3 right-3 w-[144px] aspect-video rounded-[10px] overflow-hidden bg-black border border-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.6)]">
                <video
                  ref={camVideoRef}
                  muted
                  playsInline
                  onLoadedData={() => setCamPreviewReady(true)}
                  className={`w-full h-full object-cover -scale-x-100 transition-opacity duration-150 ${
                    camPreviewReady ? 'opacity-100' : 'opacity-0'
                  }`}
                />
                {!camPreviewReady && (
                  <div className="absolute inset-0 flex items-center justify-center text-[10.5px] text-[#8E929B]">
                    Camera…
                  </div>
                )}
              </div>
            )}

            {/* Countdown Overlay */}
            {countdownRemaining !== null && (
              <div className="absolute inset-0 bg-black/60 flex flex-col items-center justify-center gap-3 z-20">
                <div className="w-16 h-16 rounded-full bg-[#121316] border border-white/25 flex items-center justify-center text-[28px] font-bold font-mono tabular-nums text-white shadow-xl">
                  {countdownRemaining}
                </div>
                <button
                  type="button"
                  onClick={handleCancelCountdown}
                  className="btn-studio-secondary h-[28px] px-3 text-[12px]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── 5A Detached Floating Recorder Control Capsule ─────────────────────── */}
        <div
          ref={menuBarRef}
          className="mt-3 relative z-30 bento-island apple-dock-capsule h-[54px] px-3 flex items-center gap-2.5 text-[#F4F4F6]"
        >
          {/* Group 1: Capture Target Mode */}
          <div className="flex items-center gap-1 relative">
            <button
              type="button"
              disabled={state !== 'idle'}
              onClick={() => {
                setTargetMode('screen')
                const firstScreen = screenSources[0]
                if (firstScreen) setSelectedSourceId(firstScreen.id)
                setOpenMenu(null)
              }}
              title="Capture Entire Screen"
              className={`relative h-[36px] px-2.5 rounded-[8px] flex flex-col items-center justify-center gap-0.5 border transition-all duration-150 active:scale-[0.97] disabled:opacity-45 ${
                targetMode === 'screen'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-white'
                  : 'border-transparent text-[#8B8E98] hover:bg-white/[0.05] hover:text-[#F4F4F6]'
              }`}
            >
              {targetMode === 'screen' && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              )}
              <Monitor className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="text-[9.5px] font-medium leading-none">Screen</span>
            </button>

            <button
              type="button"
              disabled={state !== 'idle'}
              onClick={() => {
                refreshSources()
                setOpenMenu((v) => (v === 'window' ? null : 'window'))
              }}
              title="Capture Specific Window"
              className={`relative h-[36px] px-2.5 rounded-[8px] flex flex-col items-center justify-center gap-0.5 border transition-all duration-150 active:scale-[0.97] disabled:opacity-45 ${
                targetMode === 'window' || openMenu === 'window'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-white'
                  : 'border-transparent text-[#8B8E98] hover:bg-white/[0.05] hover:text-[#F4F4F6]'
              }`}
            >
              {targetMode === 'window' && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              )}
              <AppWindow className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="text-[9.5px] font-medium leading-none">Window</span>
            </button>

            <button
              type="button"
              disabled={state !== 'idle'}
              onClick={() => {
                setTargetMode('area')
                const firstScreen = screenSources[0]
                if (firstScreen) setSelectedSourceId(firstScreen.id)
                setOpenMenu(null)
              }}
              title="Capture Selected Portion"
              className={`relative h-[36px] px-2.5 rounded-[8px] flex flex-col items-center justify-center gap-0.5 border transition-all duration-150 active:scale-[0.97] disabled:opacity-45 ${
                targetMode === 'area'
                  ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-white'
                  : 'border-transparent text-[#8B8E98] hover:bg-white/[0.05] hover:text-[#F4F4F6]'
              }`}
            >
              {targetMode === 'area' && (
                <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              )}
              <Crop className="w-3.5 h-3.5" strokeWidth={1.7} />
              <span className="text-[9.5px] font-medium leading-none">Area</span>
            </button>

            {openMenu === 'window' && (
              <div className="mac-menu animate-popover-enter absolute left-0 bottom-full mb-2 w-[260px] max-h-[260px] overflow-y-auto z-40">
                {screenSources.length > 0 && (
                  <>
                    <div className="px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                      Displays
                    </div>
                    {screenSources.map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => {
                          setSelectedSourceId(src.id)
                          setTargetMode('screen')
                          setOpenMenu(null)
                        }}
                        className="mac-menu-item"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <Monitor className="w-3.5 h-3.5 shrink-0 text-[#98989D]" />
                          <span className="truncate">{src.name}</span>
                        </span>
                        {selectedSourceId === src.id && (
                          <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                        )}
                      </button>
                    ))}
                  </>
                )}

                <div className="my-1 border-t border-white/[0.08]" />
                <div className="flex items-center justify-between px-2 py-1">
                  <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                    Windows
                  </span>
                  <button
                    type="button"
                    onClick={refreshSources}
                    title="Refresh windows"
                    className="text-[#98989D] hover:text-white p-0.5"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                </div>

                {windowSources.length === 0 ? (
                  <div className="px-2 py-1.5 text-[12px] text-[#98989D]">No windows detected</div>
                ) : (
                  windowSources.map((win) => (
                    <button
                      key={win.id}
                      type="button"
                      onClick={() => {
                        setSelectedSourceId(win.id)
                        setTargetMode('window')
                        setOpenMenu(null)
                      }}
                      className="mac-menu-item"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {win.appIcon ? (
                          <img src={win.appIcon} alt="" className="w-3.5 h-3.5 rounded shrink-0" />
                        ) : (
                          <AppWindow className="w-3.5 h-3.5 shrink-0 text-[#98989D]" />
                        )}
                        <span className="truncate">{win.name}</span>
                      </span>
                      {selectedSourceId === win.id && (
                        <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.2} />
                      )}
                    </button>
                  ))
                )}

                <div className="my-1 border-t border-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null)
                    window.electronAPI?.openVisualSourcePicker?.()
                  }}
                  className="mac-menu-item"
                >
                  <span>Pick Window on Screen…</span>
                </button>
              </div>
            )}
          </div>

          <div className="h-6 w-px bg-white/[0.12] shrink-0" />

          {/* Group 2: Media Pop-Up Selectors + Segmented VU Meter */}
          <div className="flex items-center gap-1.5 relative">
            {/* Camera Pop-Up */}
            <div className="relative">
              <button
                type="button"
                disabled={state !== 'idle'}
                onClick={() => setOpenMenu((v) => (v === 'camera' ? null : 'camera'))}
                className="mac-popup-btn max-w-[132px] disabled:opacity-45"
                title="Camera Input"
              >
                <Camera
                  className={`w-3.5 h-3.5 shrink-0 ${
                    webcamEnabled ? 'text-white' : 'text-[#8E929B]'
                  }`}
                  strokeWidth={1.75}
                />
                <span className="truncate">{activeCameraLabel}</span>
                <ChevronsUpDown className="w-3 h-3 shrink-0 text-[#8B8E98]" />
              </button>

              {openMenu === 'camera' && (
                <div className="mac-menu animate-popover-enter absolute left-0 bottom-full mb-2 w-[224px] z-40">
                  <button
                    type="button"
                    onClick={() => {
                      setWebcamEnabled(false)
                      setOpenMenu(null)
                    }}
                    className="mac-menu-item"
                  >
                    <span>None (Camera Off)</span>
                    {!webcamEnabled && <Check className="w-3.5 h-3.5" />}
                  </button>
                  {cams.length > 0 && <div className="my-1 border-t border-white/[0.08]" />}
                  {cams.map((c) => {
                    const sel = webcamEnabled && (webcamDeviceId === c.deviceId || (!webcamDeviceId && c === cams[0]))
                    return (
                      <button
                        key={c.deviceId}
                        type="button"
                        onClick={() => {
                          setWebcamDeviceId(c.deviceId)
                          setWebcamEnabled(true)
                          setOpenMenu(null)
                        }}
                        className="mac-menu-item"
                      >
                        <span className="truncate">{c.label}</span>
                        {sel && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Microphone & System Audio Pop-Up + Live Segmented VU Meter */}
            <div className="relative flex items-center gap-1">
              <button
                type="button"
                disabled={state !== 'idle'}
                onClick={() => setOpenMenu((v) => (v === 'audio' ? null : 'audio'))}
                className="mac-popup-btn max-w-[144px] disabled:opacity-45"
                title="Microphone & Computer Audio"
              >
                {micEnabled ? (
                  <Mic className="w-3.5 h-3.5 shrink-0 text-white" strokeWidth={1.75} />
                ) : sysAudioEnabled ? (
                  <Volume2 className="w-3.5 h-3.5 shrink-0 text-white" strokeWidth={1.75} />
                ) : (
                  <MicOff className="w-3.5 h-3.5 shrink-0 text-[#8E929B]" strokeWidth={1.75} />
                )}
                <span className="truncate">{activeMicLabel}</span>
                <ChevronsUpDown className="w-3 h-3 shrink-0 text-[#8B8E98]" />
              </button>

              <SegmentedVuMeter
                levels={displayedLevels}
                active={micEnabled && !isPaused}
              />

              {openMenu === 'audio' && (
                <div className="mac-menu animate-popover-enter absolute left-0 bottom-full mb-2 w-[256px] z-40">
                  <div className="flex items-center justify-between px-2 py-1.5">
                    <span className="flex items-center gap-2 text-[12.5px] font-medium">
                      <Volume2 className="w-3.5 h-3.5 text-[#D4D4D8]" />
                      <span>Computer Audio</span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sysAudioEnabled}
                      onClick={() => setSysAudioEnabled((v) => !v)}
                      className="toggle"
                    >
                      <span
                        className={`toggle-thumb ${sysAudioEnabled ? 'translate-x-4' : 'translate-x-0'}`}
                      />
                    </button>
                  </div>

                  <div className="my-1 border-t border-white/[0.08]" />
                  <div className="px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                    Microphone
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMicEnabled(false)
                      setOpenMenu(null)
                    }}
                    className="mac-menu-item"
                  >
                    <span>None (Muted)</span>
                    {!micEnabled && <Check className="w-3.5 h-3.5" />}
                  </button>

                  {mics.map((m) => {
                    const sel = micEnabled && (micDeviceId === m.deviceId || (!micDeviceId && m === mics[0]))
                    return (
                      <button
                        key={m.deviceId}
                        type="button"
                        onClick={() => {
                          setMicDeviceId(m.deviceId)
                          setMicEnabled(true)
                          setOpenMenu(null)
                        }}
                        className="mac-menu-item"
                      >
                        <span className="truncate">{m.label}</span>
                        {sel && <Check className="w-3.5 h-3.5 shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Quality & Options Pop-Up */}
            <div className="relative">
              <button
                type="button"
                disabled={state !== 'idle'}
                onClick={() => setOpenMenu((v) => (v === 'options' ? null : 'options'))}
                className="mac-popup-btn disabled:opacity-45"
                title="Capture Quality & Options"
              >
                <SlidersHorizontal className="w-3 h-3 text-[#98989D]" strokeWidth={1.7} />
                <span className="tabular-nums text-[12px]">
                  {prefs.defaultExportResolution.toUpperCase()} · {isNormalMode ? 30 : prefs.captureFps}
                </span>
                <ChevronsUpDown className="w-3 h-3 shrink-0 text-[#98989D]" />
              </button>

              {openMenu === 'options' && (
                <div className="mac-menu animate-popover-enter absolute right-0 bottom-full mb-2 w-[236px] z-40">
                  <div className="px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                    Timer
                  </div>
                  {([0, 3, 5] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => {
                        setCountdownOption(sec)
                        setOpenMenu(null)
                      }}
                      className="mac-menu-item"
                    >
                      <span>{sec === 0 ? 'None (Instant)' : `${sec} Seconds`}</span>
                      {countdownOption === sec && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}

                  <div className="my-1 border-t border-white/[0.08]" />
                  <div className="px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                    Quality
                  </div>
                  {(['1080p', '4k'] as const).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => updateCapturePrefs({ defaultExportResolution: res })}
                      className="mac-menu-item"
                    >
                      <span>{res === '1080p' ? '1080p HD' : '4K Ultra HD'}</span>
                      {prefs.defaultExportResolution === res && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}

                  {!isNormalMode && (
                    <>
                      <div className="my-1 border-t border-white/[0.08]" />
                      <div className="px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider text-[#98989D]">
                        Frame Rate
                      </div>
                      {([30, 60] as const).map((fps) => (
                        <button
                          key={fps}
                          type="button"
                          onClick={() => updateCapturePrefs({ captureFps: fps })}
                          className="mac-menu-item"
                        >
                          <span className="tabular-nums">{fps} FPS</span>
                          {prefs.captureFps === fps && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </>
                  )}

                  <div className="my-1 border-t border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null)
                      onLaunchFloatingDock()
                    }}
                    className="mac-menu-item"
                  >
                    <span className="flex items-center gap-2">
                      <PictureInPicture2 className="w-3.5 h-3.5" />
                      <span>Pop Out Floating Bar</span>
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="h-6 w-px bg-white/[0.12] shrink-0" />

          {/* Group 3: Record Shutter / Active Recording Controls */}
          <div className="flex items-center gap-1.5">
            {state === 'idle' ? (
              <button
                type="button"
                disabled={!activeSource || countdownRemaining !== null}
                onClick={handleRecordTrigger}
                title="Start Recording (Ctrl+Shift+R)"
                className="keep-white-text h-[32px] px-3 rounded-[9px] bg-[#EF4444] hover:bg-[#DC2626] text-white text-[12px] font-bold tracking-[0.04em] flex items-center gap-1.5 shadow-[0_1px_4px_rgba(239,68,68,0.28)] hover:shadow-[0_4px_16px_-2px_rgba(239,68,68,0.5)] active:scale-[0.96] transition-all duration-150 disabled:opacity-40"
              >
                <span className="w-2 h-2 rounded-full bg-white" />
                <span>REC</span>
              </button>
            ) : (
              <>
                <span className="font-mono text-[12.5px] font-semibold tabular-nums text-white px-2 h-[28px] inline-flex items-center rounded-[7px] bg-[#0C0D10] border border-white/[0.08] min-w-[54px] justify-center">
                  {state === 'saving' ? 'Saving…' : formatTimer(elapsed)}
                </span>

                <button
                  type="button"
                  disabled={state === 'saving'}
                  onClick={togglePause}
                  title={isPaused ? 'Resume' : 'Pause'}
                  className="btn-studio-secondary h-[28px] px-2 text-[12px]"
                >
                  {isPaused ? (
                    <Play className="w-3 h-3 text-[#34D399] fill-[#34D399]" />
                  ) : (
                    <Pause className="w-3 h-3 text-[#F59E0B]" />
                  )}
                </button>

                <button
                  type="button"
                  disabled={state === 'saving'}
                  onClick={dropMarker}
                  title="Highlight Marker (M)"
                  className="btn-studio-secondary h-[28px] px-2 text-[12px]"
                >
                  <Flag className="w-3 h-3 text-[#D4D4D8]" />
                  {markerCount > 0 && (
                    <span className="font-mono tabular-nums text-[10.5px]">{markerCount}</span>
                  )}
                </button>

                {!isNormalMode && (
                  <button
                    type="button"
                    disabled={state === 'saving'}
                    onClick={() => window.electronAPI?.toggleAnnotation?.()}
                    title="Screen Pen (Ctrl+D)"
                    className="btn-studio-secondary h-[28px] w-[28px] px-0"
                  >
                    <PenTool className="w-3 h-3" />
                  </button>
                )}

                <button
                  type="button"
                  disabled={state === 'saving'}
                  onClick={handleStopAndOpenEditor}
                  title="Stop & Open Editor"
                  className="keep-white-text h-[28px] px-2.5 rounded-[8px] bg-[#EF4444] hover:bg-[#DC2626] text-white text-[12px] font-semibold flex items-center gap-1.5 recording-glow active:scale-95 transition-all disabled:opacity-45"
                >
                  <Square className="w-2.5 h-2.5 fill-white" />
                  <span>Stop</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
