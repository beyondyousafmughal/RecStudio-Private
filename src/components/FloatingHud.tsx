import { useCallback, useEffect, useRef, useState } from 'react'
import { EyeOff, FileText, Flag, Mic, MicOff, Pause, PenTool, Play, Square, GripVertical, Video, VideoOff } from 'lucide-react'

type WebcamPodSize = 'sm' | 'md' | 'lg'

const HUD_POD_SIZE_KEY = 'recstudio_hud_webcam_size_v1'
const POD_SIZE_PX: Record<WebcamPodSize, number> = { sm: 58, md: 88, lg: 124 }
const POD_SIZE_ORDER: WebcamPodSize[] = ['sm', 'md', 'lg']
const POD_SIZE_LABELS: Array<{ id: WebcamPodSize; label: string }> = [
  { id: 'sm', label: 'S' },
  { id: 'md', label: 'M' },
  { id: 'lg', label: 'L' },
]

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds))
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = safe % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export default function FloatingHud() {
  const [hudState, setHudState] = useState<HudStatePayload>({
    elapsed: 0,
    isPaused: false,
    micEnabled: false,
    micLevels: [0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15],
    markerCount: 0,
    webcamEnabled: false,
    fullCamActive: false,
  })
  const [markerFlash, setMarkerFlash] = useState(false)
  const [teleprompterOpen, setTeleprompterOpen] = useState(false)
  const [annotateActive, setAnnotateActive] = useState(false)
  const [fullCamActive, setFullCamActive] = useState(false)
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
    window.electronAPI?.getHudHidden?.().then((s) => setHudHidden(Boolean(s?.hidden))).catch(() => {})
    window.electronAPI?.getHudWebcamSize?.().then((s) => {
      if (s?.size === 'sm' || s?.size === 'md' || s?.size === 'lg') {
        setPodSize(s.size)
      }
    }).catch(() => {})
    const offHidden = window.electronAPI?.onHudHiddenState?.((p) => setHudHidden(Boolean(p.hidden)))
    const offSize = window.electronAPI?.onHudWebcamSize?.((p) => {
      if (p?.size === 'sm' || p?.size === 'md' || p?.size === 'lg') {
        setPodSize(p.size)
      }
    })
    const offTp = window.electronAPI?.onTeleprompterState?.((p) => setTeleprompterOpen(Boolean(p.open)))
    const offHud = window.electronAPI?.onHudState?.((next) => {
      setHudState(next)
      if (!isNormalMode && typeof next.fullCamActive === 'boolean') {
        setFullCamActive(next.fullCamActive)
      }
    })

    let offAnn: (() => void) | undefined
    let offFullCam: (() => void) | undefined
    if (!isNormalMode) {
      window.electronAPI?.getAnnotationState?.().then((s) => setAnnotateActive(Boolean(s?.active))).catch(() => {})
      offAnn = window.electronAPI?.onAnnotationMode?.((p) => setAnnotateActive(Boolean(p.active)))
      offFullCam = window.electronAPI?.onFullCamState?.((p) => {
        setFullCamActive(Boolean(p.isFullCam))
      })
    } else {
      setAnnotateActive(false)
      setFullCamActive(false)
    }

    return () => {
      offHidden?.()
      offSize?.()
      offTp?.()
      offAnn?.()
      offHud?.()
      offFullCam?.()
    }
  }, [isNormalMode])

  const markerFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (markerFlashTimerRef.current) {
        clearTimeout(markerFlashTimerRef.current)
        markerFlashTimerRef.current = null
      }
    }
  }, [])

  const triggerMarker = () => {
    window.electronAPI?.sendHudCommand?.('drop-marker')
    setMarkerFlash(true)
    if (markerFlashTimerRef.current) clearTimeout(markerFlashTimerRef.current)
    markerFlashTimerRef.current = setTimeout(() => {
      markerFlashTimerRef.current = null
      setMarkerFlash(false)
    }, 380)
  }

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault()
        triggerMarker()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const levels = hudState.micLevels?.length === 8
    ? hudState.micLevels
    : [0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15, 0.15]

  if (hudHidden) {
    return (
      <div className="studio-light-root h-screen w-screen flex items-center justify-center bg-transparent">
        <button
          type="button"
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
              hudState.isPaused ? 'bg-[#F59E0B]' : 'bg-[#EF4444] animate-pulse-rec'
            }`}
          />
        </button>
      </div>
    )
  }

  return (
    <div className="studio-light-root h-screen w-screen flex items-center justify-center p-2 bg-transparent">
      <div className="flex items-center gap-[12px]">
        {/* Left Main Module: Fused Circular Webcam Pod (S/M/L resizable) + Live Recording Wing */}
        <div className="relative flex items-center">
          <div
            onWheel={handlePodWheel}
            style={{ width: podPx, height: podPx }}
            className={`group/pod relative z-20 -mr-[16px] rounded-full p-[2.5px] shrink-0 transition-[width,height] duration-200 ease-out hud-webcam-pod ${
              hudState.webcamEnabled ? 'is-active' : ''
            }`}
          >
            {/* Hover S | M | L Size Pill */}
            <div className="no-drag absolute -top-[28px] left-1/2 -translate-x-1/2 z-40 pb-1.5 opacity-0 pointer-events-none group-hover/pod:opacity-100 group-hover/pod:pointer-events-auto transition-opacity duration-150">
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
                if (hudState.webcamEnabled && !isNormalMode) {
                  window.electronAPI?.toggleFullCam?.()
                }
              }}
              disabled={!hudState.webcamEnabled || isNormalMode}
              title={
                hudState.webcamEnabled
                  ? isNormalMode
                    ? 'Camera recording active (Scroll to resize S/M/L)'
                    : 'Toggle Full-Screen Camera (Alt+C · Scroll to resize S/M/L)'
                  : 'Camera Off (Scroll to resize S/M/L)'
              }
              className={`no-drag w-full h-full rounded-full overflow-hidden hud-webcam-pod-ring hud-webcam-pod-lens flex items-center justify-center relative disabled:cursor-default focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                hudState.webcamEnabled
                  ? fullCamActive
                    ? '!border-[#EF4444]'
                    : '!border-[var(--accent)]'
                  : ''
              }`}
            >
              {hudState.webcamEnabled && hudState.webcamFrame ? (
                <img
                  src={hudState.webcamFrame}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-cover -scale-x-100 select-none"
                />
              ) : hudState.webcamEnabled ? (
                <Video
                  className={`w-[18px] h-[18px] ${
                    fullCamActive ? 'text-[var(--accent)]' : 'text-[var(--accent-text)]'
                  }`}
                  strokeWidth={1.8}
                />
              ) : (
                <VideoOff className="w-[18px] h-[18px]" strokeWidth={1.65} />
              )}
            </button>
            <span
              className={`pointer-events-none absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full hud-webcam-pod-dot ${
                hudState.webcamEnabled
                  ? !hudState.isPaused
                    ? 'bg-[#EF4444] animate-pulse-rec'
                    : 'bg-[var(--accent)]'
                  : 'bg-[#52525B]'
              }`}
            />
          </div>

          <div className="relative z-10 h-[46px] pl-[24px] pr-2.5 rounded-r-[14px] rounded-l-[10px] hud-studio-capsule drag-region flex items-center gap-2">
            {/* Drag handle */}
            <div
              className="drag-region w-3.5 h-7 flex items-center justify-center opacity-45 hover:opacity-85 cursor-grab active:cursor-grabbing transition-opacity shrink-0"
              title="Drag HUD"
            >
              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.6} />
            </div>

            {/* Live Pulse + Timer */}
            <div className="flex items-center gap-2 no-drag pr-0.5">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  hudState.isPaused
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#EF4444] animate-pulse-rec'
                }`}
              />
              <span className="font-mono text-[13px] font-semibold tabular-nums tracking-tight min-w-[46px]">
                {formatTimer(hudState.elapsed)}
              </span>
            </div>

            <div className="hud-divider h-5 w-px bg-white/[0.08] shrink-0" />

            {/* Live Segmented VU Meter */}
            <div className="flex items-center gap-1.5 no-drag" title={hudState.micEnabled ? 'Mic live' : 'Mic muted'}>
              {hudState.micEnabled ? (
                <Mic className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" strokeWidth={1.75} />
              ) : (
                <MicOff className="w-3.5 h-3.5 text-[#8E929B] shrink-0" strokeWidth={1.75} />
              )}
              <div className="flex items-end gap-[2px] h-3.5 w-9 justify-center">
                {levels.map((lvl, idx) => {
                  const isLit = hudState.micEnabled && !hudState.isPaused && lvl > (idx + 1) * 0.1
                  const barColor = !isLit
                    ? 'bg-white/[0.14]'
                    : idx >= 7
                    ? 'bg-[#EF4444]'
                    : idx >= 5
                    ? 'bg-[#F59E0B]'
                    : 'bg-[#34D399]'
                  const barH = isLit ? Math.min(100, Math.round(42 + idx * 8 + lvl * 28)) : 42 + idx * 8
                  return (
                    <div
                      key={idx}
                      className={`w-[2.5px] rounded-[1px] transition-[height,background-color] duration-75 ${barColor}`}
                      style={{ height: `${barH}%` }}
                    />
                  )
                })}
              </div>
            </div>

            <div className="hud-divider h-5 w-px bg-white/[0.08] shrink-0" />

            {/* Controls */}
            <div className="flex items-center gap-1.5 no-drag">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  window.electronAPI?.sendHudCommand?.('toggle-pause')
                }}
                title={hudState.isPaused ? 'Resume recording' : 'Pause recording'}
                className="hud-control-btn h-[32px] px-2.5 text-[12px] font-medium flex items-center gap-1.5 active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                {hudState.isPaused ? (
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
                  triggerMarker()
                }}
                title="Drop Highlight Marker (M or Ctrl+Shift+M)"
                className={`h-[32px] px-2 text-[12px] font-medium flex items-center gap-1 active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                  markerFlash ? 'hud-control-btn-active' : 'hud-control-btn'
                }`}
              >
                <Flag className="w-3 h-3" strokeWidth={1.75} />
                <span>M</span>
                {hudState.markerCount > 0 && (
                  <span className="font-mono tabular-nums text-[10px] px-1 rounded-[4px] bg-white/10">
                    {hudState.markerCount}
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
                  title="Live Screen Pen (Ctrl+D)"
                  className={`h-[32px] w-[32px] flex items-center justify-center active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                    annotateActive ? 'hud-control-btn-active' : 'hud-control-btn'
                  }`}
                >
                  <PenTool className="w-3.5 h-3.5" strokeWidth={1.75} />
                </button>
              )}

              {hudState.webcamEnabled && !isNormalMode && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    window.electronAPI?.toggleFullCam?.()
                  }}
                  title="Toggle Full-Screen Camera (Alt+C)"
                  className={`h-[32px] px-2 text-[12px] font-medium flex items-center gap-1 active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                    fullCamActive ? 'hud-control-btn-active' : 'hud-control-btn'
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
                  window.electronAPI?.sendHudCommand?.('stop')
                }}
                title="Stop Recording"
                className="keep-white-text h-[32px] px-3 rounded-[9px] bg-[#EF4444] hover:bg-[#F05252] text-white text-[12px] font-semibold flex items-center gap-1.5 shadow-[0_2px_10px_rgba(239,68,68,0.30)] active:scale-95 transition-all duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <Square className="w-3 h-3 fill-white" strokeWidth={1.75} />
                <span>Stop</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Detached Utility Island */}
        <div className="h-[46px] px-2 rounded-[14px] hud-studio-capsule drag-region flex items-center gap-1.5">
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.currentTarget.blur()
              window.electronAPI?.toggleTeleprompter?.()
            }}
            title="Invisible Teleprompter"
            className={`no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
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
            title={window.electronAPI?.platform === 'darwin' ? 'Hide bar (⌥H)' : 'Hide bar (Alt+H)'}
            className="no-drag hud-utility-btn w-[32px] h-[32px] flex items-center justify-center active:scale-[0.96] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          >
            <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </div>
  )
}
