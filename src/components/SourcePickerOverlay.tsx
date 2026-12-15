import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppWindow, Check, Crop, Grid, Monitor, RotateCcw, X } from 'lucide-react'

type PickerMode = 'window' | 'screen' | 'area' | 'grid'
type DragHandle = 'draw' | 'move' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

interface AreaRect {
  x: number
  y: number
  w: number
  h: number
}

const MIN_AREA_PX = 48

export default function SourcePickerOverlay() {
  const [data, setData] = useState<VisualPickerData | null>(null)
  const [mode, setMode] = useState<PickerMode>('window')
  const [hoveredWin, setHoveredWin] = useState<VisualWindowMatch | null>(null)
  const [committedArea, setCommittedArea] = useState<AreaRect | null>(null)

  // Zero-re-render DOM refs for 60fps region drag & resize
  const liveAreaRef = useRef<AreaRect | null>(null)
  const dragOpRef = useRef<{
    kind: DragHandle
    startX: number
    startY: number
    orig: AreaRect
  } | null>(null)
  const rafIdRef = useRef<number | null>(null)

  const areaBoxRef = useRef<HTMLDivElement | null>(null)
  const dimBadgeTextRef = useRef<HTMLSpanElement | null>(null)
  const actionBarRef = useRef<HTMLDivElement | null>(null)
  const scrimTopRef = useRef<HTMLDivElement | null>(null)
  const scrimBottomRef = useRef<HTMLDivElement | null>(null)
  const scrimLeftRef = useRef<HTMLDivElement | null>(null)
  const scrimRightRef = useRef<HTMLDivElement | null>(null)
  const hintPillRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    window.electronAPI
      ?.getVisualPickerData?.()
      .then((res) => {
        setData(res)
        if (!res.windowItems || res.windowItems.length === 0) {
          setMode('grid')
        }
      })
      .catch(() => {
        setMode('grid')
      })
  }, [])

  const primaryScreenSource = useMemo(() => {
    if (!data?.allSources?.length) return null
    return (
      data.allSources.find((s) => s.id.startsWith('screen:')) ??
      data.allSources[0]
    )
  }, [data])

  const windowItems = data?.windowItems ?? []
  const allSources = data?.allSources ?? []
  const screenW = data?.primaryBounds?.width ?? window.innerWidth
  const screenH = data?.primaryBounds?.height ?? window.innerHeight

  const confirmAreaRect = useCallback(
    (rect: AreaRect | null) => {
      if (!rect || rect.w < MIN_AREA_PX || rect.h < MIN_AREA_PX || !primaryScreenSource) return
      window.electronAPI?.completeVisualPicker?.({
        source: primaryScreenSource,
        cropRect: {
          normX: Math.max(0, rect.x / Math.max(1, screenW)),
          normY: Math.max(0, rect.y / Math.max(1, screenH)),
          normW: Math.min(1, rect.w / Math.max(1, screenW)),
          normH: Math.min(1, rect.h / Math.max(1, screenH)),
          pixelW: Math.round(rect.w),
          pixelH: Math.round(rect.h),
        },
        displayLabel: `Area ${Math.round(rect.w)}×${Math.round(rect.h)}`,
      })
    },
    [primaryScreenSource, screenW, screenH]
  )

  // Direct DOM painter called strictly from rAF (zero React re-renders during drag/resize)
  const applyAreaDom = useCallback((rect: AreaRect | null) => {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const visible = Boolean(rect && rect.w > 2 && rect.h > 2)

    if (hintPillRef.current) {
      hintPillRef.current.style.opacity = visible ? '0' : '1'
    }

    if (!visible || !rect) {
      if (areaBoxRef.current) areaBoxRef.current.style.display = 'none'
      if (actionBarRef.current) actionBarRef.current.style.display = 'none'
      if (scrimTopRef.current) {
        scrimTopRef.current.style.transform = 'translate3d(0px, 0px, 0)'
        scrimTopRef.current.style.width = `${vw}px`
        scrimTopRef.current.style.height = `${vh}px`
      }
      if (scrimBottomRef.current) scrimBottomRef.current.style.height = '0px'
      if (scrimLeftRef.current) scrimLeftRef.current.style.width = '0px'
      if (scrimRightRef.current) scrimRightRef.current.style.width = '0px'
      return
    }

    const x = Math.max(0, Math.round(rect.x))
    const y = Math.max(0, Math.round(rect.y))
    const w = Math.max(2, Math.min(vw - x, Math.round(rect.w)))
    const h = Math.max(2, Math.min(vh - y, Math.round(rect.h)))
    const rightX = x + w
    const bottomY = y + h

    if (areaBoxRef.current) {
      areaBoxRef.current.style.display = 'block'
      areaBoxRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
      areaBoxRef.current.style.width = `${w}px`
      areaBoxRef.current.style.height = `${h}px`
    }

    if (dimBadgeTextRef.current) {
      dimBadgeTextRef.current.textContent = `${w} × ${h}`
    }

    // 4 lightweight GPU-composited scrim panels around cutout (replaces 9999px box-shadow)
    if (scrimTopRef.current) {
      scrimTopRef.current.style.transform = 'translate3d(0px, 0px, 0)'
      scrimTopRef.current.style.width = `${vw}px`
      scrimTopRef.current.style.height = `${y}px`
    }
    if (scrimBottomRef.current) {
      scrimBottomRef.current.style.transform = `translate3d(0px, ${bottomY}px, 0)`
      scrimBottomRef.current.style.width = `${vw}px`
      scrimBottomRef.current.style.height = `${Math.max(0, vh - bottomY)}px`
    }
    if (scrimLeftRef.current) {
      scrimLeftRef.current.style.transform = `translate3d(0px, ${y}px, 0)`
      scrimLeftRef.current.style.width = `${x}px`
      scrimLeftRef.current.style.height = `${h}px`
    }
    if (scrimRightRef.current) {
      scrimRightRef.current.style.transform = `translate3d(${rightX}px, ${y}px, 0)`
      scrimRightRef.current.style.width = `${Math.max(0, vw - rightX)}px`
      scrimRightRef.current.style.height = `${h}px`
    }

    if (actionBarRef.current && actionBarRef.current.style.display !== 'none') {
      const barW = actionBarRef.current.offsetWidth || 270
      const barH = actionBarRef.current.offsetHeight || 42
      const barX = Math.max(12, Math.min(vw - barW - 12, Math.round(x + w / 2 - barW / 2)))
      const barY =
        bottomY + barH + 16 <= vh
          ? bottomY + 12
          : Math.max(64, y - barH - 12)
      actionBarRef.current.style.transform = `translate3d(${barX}px, ${barY}px, 0)`
    }
  }, [])

  const scheduleAreaPaint = useCallback(() => {
    if (rafIdRef.current !== null) return
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null
      applyAreaDom(liveAreaRef.current)
    })
  }, [applyAreaDom])

  useEffect(() => {
    if (mode !== 'area') {
      liveAreaRef.current = null
      dragOpRef.current = null
      setCommittedArea(null)
      return
    }
    applyAreaDom(committedArea)
  }, [mode, committedArea, applyAreaDom])

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current)
        rafIdRef.current = null
      }
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        window.electronAPI?.completeVisualPicker?.(null)
      } else if (e.key === 'Enter' && mode === 'area' && committedArea) {
        e.preventDefault()
        confirmAreaRect(committedArea)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode, committedArea, confirmAreaRect])

  const computeDragRect = (
    op: NonNullable<typeof dragOpRef.current>,
    clientX: number,
    clientY: number
  ): AreaRect => {
    const vw = window.innerWidth
    const vh = window.innerHeight

    if (op.kind === 'draw') {
      const cx = Math.max(0, Math.min(vw, clientX))
      const cy = Math.max(0, Math.min(vh, clientY))
      return {
        x: Math.min(op.startX, cx),
        y: Math.min(op.startY, cy),
        w: Math.abs(cx - op.startX),
        h: Math.abs(cy - op.startY),
      }
    }

    const dx = clientX - op.startX
    const dy = clientY - op.startY

    if (op.kind === 'move') {
      return {
        ...op.orig,
        x: Math.max(0, Math.min(vw - op.orig.w, op.orig.x + dx)),
        y: Math.max(0, Math.min(vh - op.orig.h, op.orig.y + dy)),
      }
    }

    let { x, y, w, h } = op.orig
    if (op.kind === 'nw' || op.kind === 'w' || op.kind === 'sw') {
      const nextX = Math.max(0, Math.min(op.orig.x + op.orig.w - MIN_AREA_PX, op.orig.x + dx))
      w = op.orig.x + op.orig.w - nextX
      x = nextX
    }
    if (op.kind === 'ne' || op.kind === 'e' || op.kind === 'se') {
      w = Math.max(MIN_AREA_PX, Math.min(vw - op.orig.x, op.orig.w + dx))
    }
    if (op.kind === 'nw' || op.kind === 'n' || op.kind === 'ne') {
      const nextY = Math.max(0, Math.min(op.orig.y + op.orig.h - MIN_AREA_PX, op.orig.y + dy))
      h = op.orig.y + op.orig.h - nextY
      y = nextY
    }
    if (op.kind === 'sw' || op.kind === 's' || op.kind === 'se') {
      h = Math.max(MIN_AREA_PX, Math.min(vh - op.orig.y, op.orig.y + op.orig.h + dy - op.orig.y))
    }
    return { x, y, w, h }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode === 'area') {
      const op = dragOpRef.current
      if (!op) return
      liveAreaRef.current = computeDragRect(op, e.clientX, e.clientY)
      scheduleAreaPaint()
      return
    }

    if (mode !== 'window') return
    const px = e.clientX
    const py = e.clientY
    const match =
      windowItems.find(
        (w) =>
          px >= w.rect.x &&
          px <= w.rect.x + w.rect.width &&
          py >= w.rect.y &&
          py <= w.rect.y + w.rect.height
      ) ?? null
    setHoveredWin(match)
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('[data-picker-toolbar="true"]')) return

    if (mode === 'window' && hoveredWin) {
      window.electronAPI?.completeVisualPicker?.({
        source: hoveredWin.source,
        cropRect: null,
        displayLabel: hoveredWin.title,
      })
      return
    }

    if (mode === 'screen' && primaryScreenSource) {
      window.electronAPI?.completeVisualPicker?.({
        source: primaryScreenSource,
        cropRect: null,
        displayLabel: 'Full Screen',
      })
      return
    }

    if (mode === 'area') {
      if ((e.target as HTMLElement).closest('[data-area-interactive="true"]')) return
      ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
      const startRect: AreaRect = { x: e.clientX, y: e.clientY, w: 0, h: 0 }
      liveAreaRef.current = startRect
      dragOpRef.current = {
        kind: 'draw',
        startX: e.clientX,
        startY: e.clientY,
        orig: startRect,
      }
      if (actionBarRef.current) actionBarRef.current.style.display = 'none'
      scheduleAreaPaint()
    }
  }

  const finishAreaPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'area' || !dragOpRef.current) return
    const op = dragOpRef.current
    dragOpRef.current = null
    try {
      ;(e.currentTarget as HTMLElement).releasePointerCapture?.(e.pointerId)
    } catch {
      // ignore
    }
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    const finalRect = liveAreaRef.current ?? computeDragRect(op, e.clientX, e.clientY)
    if (finalRect.w >= MIN_AREA_PX && finalRect.h >= MIN_AREA_PX) {
      const snapped: AreaRect = {
        x: Math.round(finalRect.x),
        y: Math.round(finalRect.y),
        w: Math.round(finalRect.w),
        h: Math.round(finalRect.h),
      }
      liveAreaRef.current = snapped
      setCommittedArea(snapped)
      applyAreaDom(snapped)
    } else {
      liveAreaRef.current = null
      setCommittedArea(null)
      applyAreaDom(null)
    }
  }

  const startHandleDrag = (kind: DragHandle, e: React.PointerEvent) => {
    e.stopPropagation()
    const base = liveAreaRef.current ?? committedArea
    if (!base) return
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    dragOpRef.current = {
      kind,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...base },
    }
  }

  const actionBarInitialPos = useMemo(() => {
    if (!committedArea) return { x: 0, y: 0 }
    const vw = window.innerWidth
    const vh = window.innerHeight
    const barW = 292
    const barH = 44
    const x = Math.max(12, Math.min(vw - barW - 12, Math.round(committedArea.x + committedArea.w / 2 - barW / 2)))
    const bottomY = committedArea.y + committedArea.h
    const y = bottomY + barH + 16 <= vh ? bottomY + 12 : Math.max(64, committedArea.y - barH - 12)
    return { x, y }
  }, [committedArea])

  return (
    <div
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={finishAreaPointer}
      onPointerCancel={finishAreaPointer}
      className={`studio-light-root bg-transparent fixed inset-0 select-none overflow-hidden ${
        mode === 'area' ? 'cursor-crosshair' : mode === 'grid' ? '' : 'cursor-pointer'
      }`}
    >
      {mode !== 'area' && (
        <div
          className={`pointer-events-none fixed inset-0 ${
            mode === 'grid' ? 'bg-black/70 backdrop-blur-md' : 'bg-black/25'
          }`}
        />
      )}
      {/* Top Floating Mode Switcher Bar */}
      <div
        data-picker-toolbar="true"
        className="fixed top-4 left-1/2 -translate-x-1/2 z-50 px-2 py-1.5 rounded-[14px] hud-studio-capsule flex items-center gap-1 text-[12.5px]"
      >
        {(
          [
            { id: 'window', label: 'Window', icon: <AppWindow className="w-3.5 h-3.5" strokeWidth={1.65} /> },
            { id: 'screen', label: 'Full Screen', icon: <Monitor className="w-3.5 h-3.5" strokeWidth={1.65} /> },
            { id: 'area', label: 'Selection', icon: <Crop className="w-3.5 h-3.5" strokeWidth={1.65} /> },
            { id: 'grid', label: 'All Thumbnails', icon: <Grid className="w-3.5 h-3.5" strokeWidth={1.65} /> },
          ] as Array<{ id: PickerMode; label: string; icon: JSX.Element }>
        ).map((item) => {
          const active = mode === item.id
          return (
            <button
              key={item.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                setMode(item.id)
                setHoveredWin(null)
              }}
              className={`h-[28px] px-2.5 rounded-[8px] flex items-center gap-1.5 font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                active
                  ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-[0_1px_8px_var(--accent-glow)]'
                  : 'text-[#9BA1AE] hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          )
        })}

        <div className="h-4 w-px bg-white/[0.12] mx-0.5" />

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => window.electronAPI?.completeVisualPicker?.(null)}
          className="h-[28px] px-2 rounded-[8px] text-[#9BA1AE] hover:text-white hover:bg-white/[0.06] flex items-center gap-1 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
          title="Cancel (Esc)"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.65} />
          <span className="text-[11px] font-mono">Esc</span>
        </button>
      </div>

      {/* Mode 1: Hover-to-Highlight Exact Window Rectangle */}
      {mode === 'window' && hoveredWin && (
        <div
          className="pointer-events-none fixed rounded-[10px] border-2 border-[var(--accent)] bg-[var(--accent-soft)] transition-all duration-75"
          style={{
            left: hoveredWin.rect.x,
            top: hoveredWin.rect.y,
            width: hoveredWin.rect.width,
            height: hoveredWin.rect.height,
            boxShadow: '0 0 0 1px rgba(255,255,255,0.12), 0 0 24px var(--accent-glow)',
          }}
        >
          <div className="keep-white-text inline-flex items-center gap-2 px-2.5 py-1 rounded-br-[8px] rounded-tl-[8px] bg-[#111319] border-r border-b border-[var(--accent-border)] text-white text-[12px] font-semibold shadow-lg max-w-[440px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
            <span className="truncate">{hoveredWin.title}</span>
            <span className="font-mono tabular-nums text-[11px] text-[var(--accent-text)] shrink-0">
              {hoveredWin.pixelWidth} × {hoveredWin.pixelHeight}
            </span>
          </div>
        </div>
      )}

      {/* Mode 2: Full Screen Highlight */}
      {mode === 'screen' && (
        <div
          className="pointer-events-none fixed inset-2 rounded-[10px] border-2 border-[var(--accent)] bg-[var(--accent-soft)]"
          style={{ boxShadow: '0 0 0 1px rgba(255,255,255,0.12), 0 0 24px var(--accent-glow)' }}
        >
          <div className="keep-white-text inline-flex items-center gap-2 px-2.5 py-1 rounded-br-[8px] rounded-tl-[8px] bg-[#111319] border-r border-b border-[var(--accent-border)] text-white text-[12px] font-semibold shadow-lg">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
            <span>Full Screen</span>
            <span className="font-mono tabular-nums text-[11px] text-[var(--accent-text)]">
              {Math.round(screenW)} × {Math.round(screenH)}
            </span>
          </div>
        </div>
      )}

      {/* Mode 3: 60fps Zero-Lag GPU Scrim + Dynamic Accent Area Selection */}
      {mode === 'area' && (
        <>
          {/* 4 GPU-composited scrim panels (avoiding expensive 9999px box-shadows) */}
          <div
            ref={scrimTopRef}
            className="pointer-events-none fixed top-0 left-0 bg-[#080A0F]/55 will-change-transform"
          />
          <div
            ref={scrimBottomRef}
            className="pointer-events-none fixed top-0 left-0 bg-[#080A0F]/55 will-change-transform"
          />
          <div
            ref={scrimLeftRef}
            className="pointer-events-none fixed top-0 left-0 bg-[#080A0F]/55 will-change-transform"
          />
          <div
            ref={scrimRightRef}
            className="pointer-events-none fixed top-0 left-0 bg-[#080A0F]/55 will-change-transform"
          />

          {/* Instruction Pill (visible before drawing) */}
          {!committedArea && (
            <div
              ref={hintPillRef}
              className="pointer-events-none fixed bottom-12 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-[10px] hud-studio-capsule text-[12.5px] flex items-center gap-2 transition-opacity duration-100"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span>Click and drag anywhere to select a custom recording region</span>
            </div>
          )}

          {/* Selection Frame (positioned directly via rAF translate3d) */}
          <div
            ref={areaBoxRef}
            data-area-interactive="true"
            onPointerDown={(e) => {
              if (!committedArea) return
              startHandleDrag('move', e)
            }}
            onDoubleClick={() => confirmAreaRect(liveAreaRef.current ?? committedArea)}
            style={{
              display: 'none',
              boxShadow: '0 0 0 1px rgba(255,255,255,0.12), 0 0 20px var(--accent-glow)',
            }}
            className="fixed top-0 left-0 z-30 border-2 border-[var(--accent)] bg-[var(--accent-soft)] cursor-move will-change-transform"
          >
            {/* Live Dimension Pill */}
            <div className="pointer-events-none keep-white-text absolute -top-7 left-0 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[6px] bg-[#111319] border border-[var(--accent-border)] shadow-md whitespace-nowrap">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span
                ref={dimBadgeTextRef}
                className="font-mono tabular-nums text-[11px] font-semibold text-white"
              >
                0 × 0
              </span>
            </div>

            {/* 8 Corner & Edge Resize Handles (shown once drawn) */}
            {committedArea &&
              (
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
                  data-area-interactive="true"
                  onPointerDown={(e) => startHandleDrag(h.id, e)}
                  className={`absolute w-[10px] h-[10px] rounded-full bg-white border-2 border-[var(--accent)] shadow-sm transition-transform duration-100 hover:scale-125 ${h.cls}`}
                />
              ))}
          </div>

          {/* Floating Confirm / Redraw / Cancel Capsule */}
          {committedArea && (
            <div
              ref={actionBarRef}
              data-picker-toolbar="true"
              style={{
                transform: `translate3d(${actionBarInitialPos.x}px, ${actionBarInitialPos.y}px, 0)`,
              }}
              className="fixed top-0 left-0 z-40 h-[42px] px-2 rounded-[12px] hud-studio-capsule flex items-center gap-1.5 will-change-transform"
            >
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => confirmAreaRect(liveAreaRef.current ?? committedArea)}
                style={{ boxShadow: '0 2px 10px var(--accent-glow)' }}
                className="h-[30px] px-3 rounded-[8px] bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-fg)] text-[12px] font-semibold flex items-center gap-1.5 active:scale-[0.97] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.2} />
                <span>Confirm Area</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  liveAreaRef.current = null
                  setCommittedArea(null)
                  applyAreaDom(null)
                }}
                title="Draw a different area"
                className="hud-control-btn h-[30px] px-2.5 text-[12px] font-medium flex items-center gap-1.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.8} />
                <span>Redraw</span>
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => window.electronAPI?.completeVisualPicker?.(null)}
                className="hud-control-btn h-[30px] px-2.5 text-[12px] font-medium flex items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <span>Cancel</span>
                <span className="text-[10.5px] font-mono opacity-65">(Esc)</span>
              </button>
            </div>
          )}
        </>
      )}

      {/* Mode 4 / Fallback: Live Thumbnail Visual Grid */}
      {mode === 'grid' && (
        <div
          data-picker-toolbar="true"
          className="fixed inset-x-0 top-20 bottom-6 px-10 overflow-y-auto flex justify-center"
        >
          {allSources.length === 0 ? (
            <div className="m-auto text-center px-6 py-8 rounded-[14px] hud-studio-capsule">
              <p className="text-[13px] font-medium text-[#F4F4F6]">
                {data ? 'No screens or capturable windows found' : 'Loading screens & windows…'}
              </p>
              <p className="text-[12px] text-[#8B8E98] mt-1">
                {data ? 'Press Esc to cancel or switch picker mode above.' : 'Please wait a moment.'}
              </p>
            </div>
          ) : (
            <div className="w-full max-w-5xl grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 content-start pb-8">
              {allSources.map((src) => (
                <button
                  type="button"
                  key={src.id}
                  onClick={() =>
                    window.electronAPI?.completeVisualPicker?.({
                      source: src,
                      cropRect: null,
                      displayLabel: src.name,
                    })
                  }
                  className="group rounded-[12px] bg-[#14161B] border border-white/[0.09] overflow-hidden text-left transition-all hover:border-[var(--accent)] hover:ring-1 hover:ring-[var(--accent-border)]"
                >
                  <div className="theme-media-dark aspect-video bg-[#08090B] overflow-hidden relative">
                    <img
                      src={src.thumbnail}
                      alt={src.name}
                      className="w-full h-full object-cover"
                    />
                    <span className="thumb-badge keep-white-text absolute top-2 left-2 px-1.5 py-0.5 rounded-[5px] bg-[#111319]/90 border border-[var(--accent-border)] text-[10px] font-mono text-white">
                      {src.id.startsWith('screen:') ? 'Screen' : 'Window'}
                    </span>
                  </div>
                  <div className="p-2.5 flex items-center gap-2">
                    {src.appIcon && (
                      <img src={src.appIcon} alt="" className="w-4 h-4 rounded shrink-0" />
                    )}
                    <span className="text-[12.5px] font-medium text-[#F4F4F6] truncate">{src.name}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
