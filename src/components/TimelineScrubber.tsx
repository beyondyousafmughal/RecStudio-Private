import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Scissors,
  Plus,
  Trash2,
  RotateCcw,
  ZoomIn,
  Volume2,
  Film,
  Sparkles,
  ArrowUpRight,
  CircleDot,
  Type,
  Lock,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Layers,
  PenTool,
  Highlighter,
  Circle,
  Square,
  Hash,
  MessageSquareText,
  Snowflake,
  Sun,
  Music,
  Loader2,
  Check,
  Video,
  Minus,
  Copy,
  Maximize2,
  Undo2,
  Redo2,
} from 'lucide-react'
import { CaptionSegment, rescaleCaptionSegment } from '../utils/captions'
import StudioSlider from './StudioSlider'
import {
  CONNECT_ZOOMS_MAX_GAP_MS,
  type CalloutKind,
  type ClickPoint,
  type HighlightMarker,
  type KeystrokeEvent,
  type ZoomSegment,
} from '../utils/autoZoom'
import {
  CutRange,
  FreezeFrameItem,
  SpeedMultiplier,
  SpeedRange,
  Track1Clip,
  buildTrack1Clips,
  generateFallbackWaveform,
  mapSourceToTimelineTime,
  mapTimelineToSourceTime,
} from '../utils/timelineEdit'
import type { BackgroundMusicConfig } from '../utils/musicEngine'

export interface SelectionRange {
  startMs: number
  endMs: number
}

export type TimelineOverlayRef = {
  kind: 'blur' | 'spotlight' | 'callout' | 'live' | 'fullcam'
  id: string
}

export interface OverlayTimelineItem {
  kind: 'blur' | 'spotlight' | 'callout' | 'live' | 'fullcam'
  id: string
  label: string
  subType: string
  color: string
  startMs: number
  endMs: number
}

interface TimelineScrubberProps {
  isPlaying: boolean
  currentTimeMs: number
  durationMs: number
  editedDurationMs: number
  clicks: ClickPoint[]
  keystrokes: KeystrokeEvent[]
  markers?: HighlightMarker[]
  segments: ZoomSegment[]
  autoZoomEnabled: boolean
  connectZooms?: boolean
  globalZoomStrength: number
  clickZoomDurationMs?: number
  onChangeClickZoomDurationMs?: (durationMs: number) => void
  onRegenerateSmartZooms?: () => void
  rmsWindows: number[]
  splitPointsMs: number[]
  cuts: CutRange[]
  silenceCount: number
  silenceRemoved: boolean
  speedRanges: SpeedRange[]
  selection: SelectionRange | null
  overlays?: OverlayTimelineItem[]
  selectedOverlay?: TimelineOverlayRef | null
  onSelectOverlay?: (ref: TimelineOverlayRef | null) => void
  onUpdateOverlayTiming?: (
    ref: TimelineOverlayRef,
    startMs: number,
    endMs: number,
    commit?: boolean
  ) => void
  onDuplicateOverlay?: (ref: TimelineOverlayRef) => void
  onDeleteOverlay?: (ref: TimelineOverlayRef) => void
  autoDetectingBlurId?: string | null
  autoDetectProgressPct?: number
  autoDetectConfirmedBlurId?: string | null
  onAutoDetectBlurRange?: (blurId: string) => void
  onCancelAutoDetectBlur?: () => void
  captions?: CaptionSegment[]
  selectedCaptionId?: string | null
  onSelectCaption?: (id: string | null) => void
  onUpdateCaption?: (next: CaptionSegment, commit?: boolean) => void
  onDeleteCaption?: (id: string) => void
  onTogglePlay: () => void
  onSeek: (timeMs: number) => void
  onSelectionChange: (range: SelectionRange | null) => void
  onToggleSilenceRemoval: () => void
  onApplySpeed: (speed: SpeedMultiplier) => void
  onCutSelection: () => void
  onSplitAtPlayhead: (timeMs: number) => void
  onCutClip: (startMs: number, endMs: number) => void
  onRestoreClip: (cutId?: string, reason?: 'silence' | 'manual') => void
  onUpdateZoomSegment: (seg: ZoomSegment, commit?: boolean) => void
  onDuplicateZoomSegment?: (id: string) => void
  onDeleteZoomSegment: (id: string) => void
  onAddZoomAtPlayhead: (timeMs: number) => void
  onClearEdits: () => void
  onToggleBlurTool?: () => void
  onToggleSpotlightTool?: () => void
  onStartCallout?: (kind: CalloutKind) => void
  onAddFullCamAtPlayhead?: (timeMs: number) => void
  hasWebcam?: boolean
  blurCount?: number
  spotlightCount?: number
  calloutCount?: number
  sourceDurationMs?: number
  freezeFrames?: FreezeFrameItem[]
  onAddFreezeFrame?: (timelineMs: number) => void
  onUpdateFreezeFrame?: (item: FreezeFrameItem, commit?: boolean) => void
  onDeleteFreezeFrame?: (id: string) => void
  musicConfig?: BackgroundMusicConfig | null
  onUpdateMusicConfig?: (next: BackgroundMusicConfig, commit?: boolean) => void
  onRemoveMusic?: () => void
  onRegisterDeleteAction?: (fn: (() => boolean) | null) => void
  subscribePlayhead?: (cb: (timeMs: number) => void) => () => void
  performanceMode?: 'normal' | 'advanced'
  videoUrl?: string
  videoClipTitle?: string
  canUndo?: boolean
  canRedo?: boolean
  onUndo?: () => void
  onRedo?: () => void
}

function formatMs(ms: number): string {
  if (!Number.isFinite(ms) || Number.isNaN(ms)) return '00:00.0'
  const safe = Math.max(0, ms)
  const totalSeconds = safe / 1000
  const mins = Math.floor(totalSeconds / 60)
  const secs = Math.floor(totalSeconds % 60)
  const tenths = Math.floor((safe % 1000) / 100)
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`
}

function formatCompactClock(ms: number): string {
  if (!Number.isFinite(ms) || Number.isNaN(ms)) return '0:00.0'
  const safe = Math.max(0, ms)
  const totalSeconds = safe / 1000
  const mins = Math.floor(totalSeconds / 60)
  const secs = Math.floor(totalSeconds % 60)
  const tenths = Math.floor((safe % 1000) / 100)
  return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
}

function formatRulerTick(ms: number): string {
  const safe = Math.max(0, ms)
  const totalSec = Math.floor(safe / 1000)
  const mins = Math.floor(totalSec / 60)
  const secs = totalSec % 60
  return `${mins}:${String(secs).padStart(2, '0')}`
}

const filmstripCache = new Map<string, string[]>()
const FILMSTRIP_FRAME_COUNT = 14

const SPEEDS: SpeedMultiplier[] = [1, 2, 4, 8]
const TIMELINE_ZOOM_LEVELS = [1, 1.5, 2, 4]

type ZoomDragState = {
  segId: string
  mode: 'move' | 'left' | 'right'
  startClientX: number
  moved: boolean
  orig: ZoomSegment
  lastSeg?: ZoomSegment
}

type OverlayPillDragState = {
  ref: TimelineOverlayRef
  mode: 'move' | 'left' | 'right'
  startClientX: number
  moved: boolean
  origStartMs: number
  origEndMs: number
  lastStartMs: number
  lastEndMs: number
}

type CaptionPillDragState = {
  orig: CaptionSegment
  mode: 'move' | 'left' | 'right'
  startClientX: number
  moved: boolean
  lastNext: CaptionSegment
}

type FreezePillDragState = {
  orig: FreezeFrameItem
  mode: 'move' | 'right'
  startClientX: number
  moved: boolean
  lastNext: FreezeFrameItem
}

type MusicPillDragState = {
  orig: BackgroundMusicConfig
  mode: 'move' | 'left' | 'right'
  startClientX: number
  moved: boolean
  lastNext: BackgroundMusicConfig
}

function OverlayMiniIcon({ subType }: { subType: string }) {
  switch (subType) {
    case 'blur':
      return <Lock className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'spotlight':
      return <Sun className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'arrow':
      return <ArrowUpRight className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'ring':
      return <CircleDot className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'badge':
      return <Type className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'pen':
      return <PenTool className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'highlighter':
      return <Highlighter className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'circle':
      return <Circle className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'box':
      return <Square className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'step':
      return <Hash className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    case 'fullcam':
      return <Video className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
    default:
      return <Layers className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
  }
}

const OVERLAY_COLLAPSED_HEIGHT_PX = 30
const OVERLAY_LANE_HEIGHT_PX = 22
const OVERLAY_LANE_GAP_PX = 3
const OVERLAY_TRACK_PAD_Y_PX = 4
const OVERLAY_MAX_VISIBLE_HEIGHT_PX = 124
const OVERLAY_CLUSTER_GAP_MS = 120
const TIMELINE_DEFAULT_HEIGHT_PX = 258
const TIMELINE_MIN_HEIGHT_PX = 215
const TIMELINE_MAX_HEIGHT_PX = 330
const ZOOM_LANE_HEIGHT_PX = 58

function getNleOverlayColors(
  kind: OverlayTimelineItem['kind'],
  isMixed = false
): { bg: string; border: string } {
  if (isMixed) {
    return { bg: 'rgba(20, 184, 166, 0.22)', border: 'rgba(45, 212, 191, 0.46)' }
  }
  switch (kind) {
    case 'live':
      return { bg: 'rgba(20, 184, 166, 0.20)', border: 'rgba(45, 212, 191, 0.45)' }
    case 'blur':
    case 'spotlight':
      return { bg: 'rgba(6, 182, 212, 0.19)', border: 'rgba(34, 211, 238, 0.44)' }
    case 'callout':
    case 'fullcam':
    default:
      return { bg: 'rgba(13, 148, 136, 0.21)', border: 'rgba(45, 212, 191, 0.46)' }
  }
}

type TimelineContextMenuState =
  | { kind: 'overlay-group'; x: number; y: number; cluster: OverlayCollapsedCluster }
  | { kind: 'overlay'; x: number; y: number; item: OverlayTimelineItem }
  | { kind: 'zoom'; x: number; y: number; seg: ZoomSegment }
  | { kind: 'clip'; x: number; y: number; clip: Track1Clip }
  | null

interface OverlayCollapsedCluster {
  id: string
  items: OverlayTimelineItem[]
  startMs: number
  endMs: number
  label: string
  subType: string
  color: string
  isMixed: boolean
}

function getOverlayCategoryLabel(item: OverlayTimelineItem): string {
  switch (item.kind) {
    case 'blur':
      return 'Blur'
    case 'spotlight':
      return 'Spotlight'
    case 'fullcam':
      return 'Full Cam'
    case 'callout':
      if (item.subType === 'arrow') return 'Arrow'
      if (item.subType === 'ring') return 'Ring'
      return 'Badge'
    case 'live':
      if (item.subType === 'pen') return 'Pen'
      if (item.subType === 'highlighter') return 'Highlight'
      if (item.subType === 'circle') return 'Circle'
      if (item.subType === 'arrow') return 'Arrow'
      if (item.subType === 'box') return 'Box'
      if (item.subType === 'step') return 'Steps'
      return 'Live'
  }
}

function TimelineScrubber({
  isPlaying,
  currentTimeMs,
  durationMs,
  editedDurationMs,
  clicks,
  keystrokes,
  markers = [],
  segments,
  autoZoomEnabled,
  connectZooms = false,
  globalZoomStrength,
  clickZoomDurationMs = 1850,
  onChangeClickZoomDurationMs,
  onRegenerateSmartZooms,
  rmsWindows,
  splitPointsMs,
  cuts,
  silenceCount,
  silenceRemoved,
  speedRanges,
  selection,
  overlays = [],
  selectedOverlay = null,
  onSelectOverlay,
  onUpdateOverlayTiming,
  onDuplicateOverlay,
  onDeleteOverlay,
  autoDetectingBlurId = null,
  autoDetectProgressPct = 0,
  autoDetectConfirmedBlurId = null,
  onAutoDetectBlurRange,
  onCancelAutoDetectBlur,
  captions = [],
  selectedCaptionId = null,
  onSelectCaption,
  onUpdateCaption,
  onDeleteCaption,
  onTogglePlay,
  onSeek,
  onSelectionChange,
  onToggleSilenceRemoval,
  onApplySpeed,
  onCutSelection,
  onSplitAtPlayhead,
  onCutClip,
  onRestoreClip,
  onUpdateZoomSegment,
  onDuplicateZoomSegment,
  onDeleteZoomSegment,
  onAddZoomAtPlayhead,
  onClearEdits,
  onToggleBlurTool,
  onToggleSpotlightTool,
  onStartCallout,
  onAddFullCamAtPlayhead,
  hasWebcam = false,
  blurCount = 0,
  spotlightCount = 0,
  calloutCount = 0,
  sourceDurationMs,
  freezeFrames = [],
  onAddFreezeFrame,
  onUpdateFreezeFrame,
  onDeleteFreezeFrame,
  musicConfig = null,
  onUpdateMusicConfig,
  onRemoveMusic,
  onRegisterDeleteAction,
  subscribePlayhead,
  performanceMode = 'advanced',
  videoUrl = '',
  videoClipTitle = '',
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
}: TimelineScrubberProps) {
  const isNormalMode = performanceMode === 'normal'
  const lanesRef = useRef<HTMLDivElement | null>(null)
  const addMenuRef = useRef<HTMLDivElement | null>(null)
  const addMenuPopoverRef = useRef<HTMLDivElement | null>(null)
  const playheadNeedleRef = useRef<HTMLDivElement | null>(null)
  const playheadBadgeBoxRef = useRef<HTMLDivElement | null>(null)
  const playheadBadgeTimeRef = useRef<HTMLSpanElement | null>(null)
  const timecodeCurRef = useRef<HTMLSpanElement | null>(null)
  const lanesWidthRef = useRef<number>(0)
  const [lanesWidthPx, setLanesWidthPx] = useState<number>(800)
  const [dragMode, setDragMode] = useState<'none' | 'seek' | 'select'>('none')
  const selectAnchorRef = useRef<number>(0)

  const [timelineZoom, setTimelineZoom] = useState<number>(1)
  const [filmstripFrames, setFilmstripFrames] = useState<string[]>(() =>
    videoUrl && filmstripCache.has(videoUrl) ? filmstripCache.get(videoUrl)! : []
  )
  const [timelineHeightPx, setTimelineHeightPx] = useState<number>(TIMELINE_DEFAULT_HEIGHT_PX)
  const [isResizingTimeline, setIsResizingTimeline] = useState(false)
  const resizeDragRef = useRef<{ startY: number; startH: number } | null>(null)
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null)
  const [selectedZoomId, setSelectedZoomId] = useState<string | null>(null)
  const [selectedFreezeId, setSelectedFreezeId] = useState<string | null>(null)
  const [selectedMusic, setSelectedMusic] = useState(false)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [addMenuPos, setAddMenuPos] = useState<{ left: number; bottom: number } | null>(null)
  const [overlaysExpanded, setOverlaysExpanded] = useState(false)
  const overlaysScrollRef = useRef<HTMLDivElement | null>(null)
  const overlaysTrackRef = useRef<HTMLDivElement | null>(null)
  const [overlaysScrollState, setOverlaysScrollState] = useState({ canUp: false, canDown: false })
  const [highlightedClusterKeys, setHighlightedClusterKeys] = useState<Set<string> | null>(null)
  const clusterFlashTimerRef = useRef<number | null>(null)
  const hoverGuideRef = useRef<HTMLDivElement | null>(null)
  const hoverTimeRef = useRef<HTMLSpanElement | null>(null)
  const [contextMenu, setContextMenu] = useState<TimelineContextMenuState>(null)
  const contextMenuRef = useRef<HTMLDivElement | null>(null)
  const zoomDragRef = useRef<ZoomDragState | null>(null)
  const overlayDragRef = useRef<OverlayPillDragState | null>(null)
  const captionDragRef = useRef<CaptionPillDragState | null>(null)
  const freezeDragRef = useRef<FreezePillDragState | null>(null)
  const musicDragRef = useRef<MusicPillDragState | null>(null)
  const playheadDragRef = useRef(false)
  const clipDragDownRef = useRef<{ id: string; x: number } | null>(null)

  const openContextMenu = useCallback(
    (
      e: React.MouseEvent,
      factory: (coords: { x: number; y: number }) => TimelineContextMenuState
    ) => {
      e.preventDefault()
      e.stopPropagation()
      const x = Math.max(8, Math.min(e.clientX, window.innerWidth - 208))
      const y = Math.max(8, Math.min(e.clientY, window.innerHeight - 220))
      setAddMenuOpen(false)
      setContextMenu(factory({ x, y }))
    },
    []
  )

  useEffect(() => {
    if (!contextMenu) return
    const onDown = (e: MouseEvent) => {
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setContextMenu(null)
    }
    const onBlur = () => setContextMenu(null)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', onBlur)
    }
  }, [contextMenu])

  useEffect(() => {
    return () => {
      if (clusterFlashTimerRef.current !== null) {
        window.clearTimeout(clusterFlashTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!addMenuOpen) return
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        addMenuRef.current?.contains(target) ||
        addMenuPopoverRef.current?.contains(target)
      ) {
        return
      }
      setAddMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddMenuOpen(false)
    }
    const onResizeOrBlur = () => setAddMenuOpen(false)
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onResizeOrBlur)
    window.addEventListener('blur', onResizeOrBlur)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResizeOrBlur)
      window.removeEventListener('blur', onResizeOrBlur)
    }
  }, [addMenuOpen])

  const safeDuration =
    Number.isFinite(durationMs) && durationMs > 0 ? Math.max(200, durationMs) : 1000
  const safeEditedDuration =
    Number.isFinite(editedDurationMs) && editedDurationMs > 0 ? editedDurationMs : safeDuration
  const safeCurrentTime =
    Number.isFinite(currentTimeMs) && currentTimeMs >= 0
      ? Math.min(safeDuration, currentTimeMs)
      : 0

  const trySetPointerCapture = useCallback((el: EventTarget | null, pointerId: number) => {
    try {
      ;(el as HTMLElement | null)?.setPointerCapture?.(pointerId)
    } catch {
      // ignore capture failure on synthetic or cancelled pointers
    }
  }, [])

  const tryReleasePointerCapture = useCallback((el: EventTarget | null, pointerId: number) => {
    try {
      const target = el as HTMLElement | null
      if (target?.hasPointerCapture?.(pointerId)) {
        target.releasePointerCapture(pointerId)
      }
    } catch {
      // ignore release failure
    }
  }, [])

  const cancelAllDrags = useCallback(() => {
    const zDrag = zoomDragRef.current
    if (zDrag?.moved && zDrag.lastSeg) {
      onUpdateZoomSegment(zDrag.lastSeg, true)
    }
    const oDrag = overlayDragRef.current
    if (oDrag?.moved && onUpdateOverlayTiming) {
      onUpdateOverlayTiming(oDrag.ref, oDrag.lastStartMs, oDrag.lastEndMs, true)
    }
    const cDrag = captionDragRef.current
    if (cDrag?.moved && onUpdateCaption) {
      onUpdateCaption(cDrag.lastNext, true)
    }
    const fDrag = freezeDragRef.current
    if (fDrag?.moved && onUpdateFreezeFrame) {
      onUpdateFreezeFrame(fDrag.lastNext, true)
    }
    const mDrag = musicDragRef.current
    if (mDrag?.moved && onUpdateMusicConfig) {
      onUpdateMusicConfig(mDrag.lastNext, true)
    }
    zoomDragRef.current = null
    overlayDragRef.current = null
    captionDragRef.current = null
    freezeDragRef.current = null
    musicDragRef.current = null
    playheadDragRef.current = false
    clipDragDownRef.current = null
    resizeDragRef.current = null
    setIsResizingTimeline(false)
    setDragMode('none')
  }, [
    onUpdateZoomSegment,
    onUpdateOverlayTiming,
    onUpdateCaption,
    onUpdateFreezeFrame,
    onUpdateMusicConfig,
  ])

  useEffect(() => {
    window.addEventListener('blur', cancelAllDrags)
    return () => window.removeEventListener('blur', cancelAllDrags)
  }, [cancelAllDrags])

  useEffect(() => {
    if (isNormalMode) {
      setSelectedZoomId(null)
      setSelectedFreezeId(null)
    }
  }, [isNormalMode])

  const livePlayheadMsRef = useRef<number>(safeCurrentTime)
  const lastFormattedTimeRef = useRef<string>(formatMs(safeCurrentTime))
  const lastCompactTimeRef = useRef<string>(formatCompactClock(safeCurrentTime))

  // Async cached offscreen video thumbnail filmstrip extractor (runs once per videoUrl)
  useEffect(() => {
    if (!videoUrl) {
      setFilmstripFrames([])
      return
    }
    const cached = filmstripCache.get(videoUrl)
    if (cached && cached.length > 0) {
      setFilmstripFrames(cached)
      return
    }
    setFilmstripFrames([])
    let cancelled = false
    const vid = document.createElement('video')
    vid.muted = true
    vid.playsInline = true
    vid.preload = 'auto'
    vid.crossOrigin = 'anonymous'

    const canvas = document.createElement('canvas')
    canvas.width = 96
    canvas.height = 54
    const ctx = canvas.getContext('2d')

    const cleanup = () => {
      try {
        vid.pause()
        vid.removeAttribute('src')
        vid.load()
      } catch {
        // ignore
      }
      canvas.width = 0
      canvas.height = 0
    }

    const extract = async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          const onMeta = () => {
            vid.removeEventListener('loadedmetadata', onMeta)
            vid.removeEventListener('error', onErr)
            resolve()
          }
          const onErr = () => {
            vid.removeEventListener('loadedmetadata', onMeta)
            vid.removeEventListener('error', onErr)
            reject(new Error('Filmstrip metadata load failed'))
          }
          vid.addEventListener('loadedmetadata', onMeta)
          vid.addEventListener('error', onErr)
          vid.src = videoUrl
        })
        if (cancelled || !ctx) return

        const dur =
          Number.isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : Math.max(0.5, (sourceDurationMs || durationMs || 1000) / 1000)
        const frames: string[] = []
        for (let i = 0; i < FILMSTRIP_FRAME_COUNT; i++) {
          if (cancelled) return
          const targetSec = Math.min(
            Math.max(0.05, dur - 0.05),
            Math.max(0.05, ((i + 0.5) / FILMSTRIP_FRAME_COUNT) * dur)
          )
          await new Promise<void>((resolve) => {
            let done = false
            const finish = () => {
              if (done) return
              done = true
              window.clearTimeout(timer)
              vid.removeEventListener('seeked', finish)
              resolve()
            }
            const timer = window.setTimeout(finish, 1200)
            vid.addEventListener('seeked', finish)
            try {
              vid.currentTime = targetSec
            } catch {
              finish()
            }
          })
          if (cancelled) return
          try {
            ctx.drawImage(vid, 0, 0, 96, 54)
            frames.push(canvas.toDataURL('image/jpeg', 0.62))
          } catch {
            // ignore individual frame extraction errors
          }
        }
        if (!cancelled && frames.length > 0) {
          if (filmstripCache.size >= 12) {
            const oldestKey = filmstripCache.keys().next().value
            if (oldestKey !== undefined) filmstripCache.delete(oldestKey)
          }
          filmstripCache.set(videoUrl, frames)
          setFilmstripFrames(frames)
        }
      } catch {
        // graceful fallback to slate bar if video extraction fails
      } finally {
        cleanup()
      }
    }

    void extract()
    return () => {
      cancelled = true
      cleanup()
    }
  }, [videoUrl, sourceDurationMs, durationMs])

  const applyPlayheadDom = useCallback(
    (ms: number) => {
      const clamped = Number.isFinite(ms) ? Math.min(safeDuration, Math.max(0, ms)) : 0
      livePlayheadMsRef.current = clamped

      const needle = playheadNeedleRef.current
      if (needle) {
        const w = lanesWidthRef.current || lanesRef.current?.clientWidth || 0
        if (w > 0) {
          const px = (clamped / safeDuration) * w
          needle.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`
          if (playheadBadgeBoxRef.current) {
            const halfPill = 24
            let shiftX = -50
            if (px < halfPill) {
              const offsetPx = halfPill - px
              playheadBadgeBoxRef.current.style.transform = `translate3d(calc(-50% + ${offsetPx.toFixed(1)}px), 0, 0)`
            } else if (px > w - halfPill) {
              const offsetPx = px - (w - halfPill)
              playheadBadgeBoxRef.current.style.transform = `translate3d(calc(-50% - ${offsetPx.toFixed(1)}px), 0, 0)`
            } else {
              playheadBadgeBoxRef.current.style.transform = `translate3d(${shiftX}%, 0, 0)`
            }
          }
        }
      }

      const tcEl = timecodeCurRef.current
      if (tcEl) {
        const nextStr = formatMs(clamped)
        if (nextStr !== lastFormattedTimeRef.current) {
          lastFormattedTimeRef.current = nextStr
          tcEl.textContent = nextStr
        }
      }

      const badgeTimeEl = playheadBadgeTimeRef.current
      if (badgeTimeEl) {
        const compactStr = formatCompactClock(clamped)
        if (compactStr !== lastCompactTimeRef.current) {
          lastCompactTimeRef.current = compactStr
          badgeTimeEl.textContent = compactStr
        }
      }
    },
    [safeDuration]
  )

  useLayoutEffect(() => {
    const el = lanesRef.current
    if (!el) return
    lanesWidthRef.current = el.clientWidth
    setLanesWidthPx(el.clientWidth)
    applyPlayheadDom(livePlayheadMsRef.current)
    const ro = new ResizeObserver(() => {
      if (!lanesRef.current) return
      const w = lanesRef.current.clientWidth
      lanesWidthRef.current = w
      setLanesWidthPx(w)
      applyPlayheadDom(livePlayheadMsRef.current)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [timelineZoom, safeDuration, applyPlayheadDom])

  useEffect(() => {
    applyPlayheadDom(safeCurrentTime)
  }, [safeCurrentTime, applyPlayheadDom])

  // Re-apply imperative playhead transform when layout/duration changes
  useLayoutEffect(() => {
    applyPlayheadDom(livePlayheadMsRef.current)
  }, [timelineZoom, safeDuration, applyPlayheadDom])

  useEffect(() => {
    if (!subscribePlayhead) return
    return subscribePlayhead((ms) => {
      applyPlayheadDom(ms)
    })
  }, [subscribePlayhead, applyPlayheadDom])

  const safeClicks = useMemo(() => (Array.isArray(clicks) ? clicks : []), [clicks])
  const safeKeystrokes = useMemo(() => (Array.isArray(keystrokes) ? keystrokes : []), [keystrokes])
  const safeSegments = useMemo(() => (Array.isArray(segments) ? segments : []), [segments])
  const safeCuts = useMemo(() => (Array.isArray(cuts) ? cuts : []), [cuts])
  const safeSpeedRanges = useMemo(() => (Array.isArray(speedRanges) ? speedRanges : []), [speedRanges])
  const safeSplits = useMemo(() => (Array.isArray(splitPointsMs) ? splitPointsMs : []), [splitPointsMs])

  const orderedZoomSegments = useMemo(
    () => [...safeSegments].sort((a, b) => a.inStartMs - b.inStartMs),
    [safeSegments]
  )

  const safeFreezes = useMemo(
    () =>
      isNormalMode || !Array.isArray(freezeFrames)
        ? []
        : [...freezeFrames].sort((a, b) => a.sourceMs - b.sourceMs),
    [isNormalMode, freezeFrames]
  )
  const safeSrcDuration =
    Number.isFinite(sourceDurationMs) && (sourceDurationMs ?? 0) > 0
      ? Math.max(200, sourceDurationMs!)
      : safeDuration

  const track1Clips: Track1Clip[] = useMemo(
    () => buildTrack1Clips(safeSrcDuration, safeSplits, safeCuts, safeSpeedRanges),
    [safeSrcDuration, safeSplits, safeCuts, safeSpeedRanges]
  )

  const selectedFreeze = useMemo(
    () => safeFreezes.find((f) => f.id === selectedFreezeId) ?? null,
    [safeFreezes, selectedFreezeId]
  )

  const selectedClip = useMemo(
    () => track1Clips.find((c) => c.id === selectedClipId) ?? null,
    [track1Clips, selectedClipId]
  )

  const selectedZoomSeg = useMemo(
    () => safeSegments.find((s) => s.id === selectedZoomId) ?? null,
    [safeSegments, selectedZoomId]
  )

  useEffect(() => {
    if (!musicConfig) setSelectedMusic(false)
  }, [musicConfig])

  useEffect(() => {
    if (selectedOverlay || selectedCaptionId) {
      setSelectedZoomId(null)
      setSelectedClipId(null)
      setSelectedFreezeId(null)
      setSelectedMusic(false)
    }
  }, [selectedOverlay, selectedCaptionId])

  useEffect(() => {
    if (!onRegisterDeleteAction) return
    onRegisterDeleteAction(() => {
      if (selectedFreeze && onDeleteFreezeFrame) {
        onDeleteFreezeFrame(selectedFreeze.id)
        setSelectedFreezeId(null)
        return true
      }
      if (selectedZoomSeg) {
        onDeleteZoomSegment(selectedZoomSeg.id)
        setSelectedZoomId(null)
        return true
      }
      if (selectedMusic && musicConfig && onRemoveMusic) {
        onRemoveMusic()
        setSelectedMusic(false)
        return true
      }
      if (selectedClip && !selectedClip.isCut && track1Clips.length > 1) {
        onCutClip(selectedClip.startMs, selectedClip.endMs)
        setSelectedClipId(null)
        return true
      }
      return false
    })
    return () => onRegisterDeleteAction(null)
  }, [
    onRegisterDeleteAction,
    selectedFreeze,
    onDeleteFreezeFrame,
    selectedZoomSeg,
    onDeleteZoomSegment,
    selectedMusic,
    musicConfig,
    onRemoveMusic,
    selectedClip,
    track1Clips.length,
    onCutClip,
  ])

  const safeOverlays = Array.isArray(overlays) ? overlays : []
  const overlayLanes = useMemo(() => {
    const packLanes = (items: OverlayTimelineItem[]): OverlayTimelineItem[][] => {
      if (items.length === 0) return []
      const sorted = [...items].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
      const lanes: OverlayTimelineItem[][] = []
      const laneEnds: number[] = []
      for (const item of sorted) {
        let placed = false
        for (let i = 0; i < lanes.length; i++) {
          if (item.startMs >= laneEnds[i]) {
            lanes[i].push(item)
            laneEnds[i] = item.endMs
            placed = true
            break
          }
        }
        if (!placed) {
          lanes.push([item])
          laneEnds.push(item.endMs)
        }
      }
      return lanes
    }

    const blurItems = safeOverlays.filter((o) => o.kind === 'blur')
    const otherItems = safeOverlays.filter((o) => o.kind !== 'blur')
    const blurLanes = packLanes(blurItems).map((items) => ({ kind: 'blur' as const, items }))
    const otherLanes = packLanes(otherItems).map((items) => ({ kind: 'other' as const, items }))
    const combined = [...blurLanes, ...otherLanes]
    return combined.length > 0 ? combined : [{ kind: 'other' as const, items: [] as OverlayTimelineItem[] }]
  }, [safeOverlays])

  const hasMultipleOverlayLanes = overlayLanes.length > 1
  const isOverlaysExpanded = overlaysExpanded && hasMultipleOverlayLanes

  useEffect(() => {
    if (!hasMultipleOverlayLanes && overlaysExpanded) {
      setOverlaysExpanded(false)
    }
  }, [hasMultipleOverlayLanes, overlaysExpanded])

  const overlaysContentHeightPx =
    overlayLanes.length <= 1
      ? OVERLAY_COLLAPSED_HEIGHT_PX
      : overlayLanes.length * OVERLAY_LANE_HEIGHT_PX +
        (overlayLanes.length - 1) * OVERLAY_LANE_GAP_PX +
        OVERLAY_TRACK_PAD_Y_PX * 2
  const overlaysVisibleHeightPx = isOverlaysExpanded
    ? Math.min(overlaysContentHeightPx, OVERLAY_MAX_VISIBLE_HEIGHT_PX)
    : OVERLAY_COLLAPSED_HEIGHT_PX
  const overlaysHasVerticalOverflow =
    isOverlaysExpanded && overlaysContentHeightPx > OVERLAY_MAX_VISIBLE_HEIGHT_PX

  const overlayCollapsedClusters = useMemo<OverlayCollapsedCluster[]>(() => {
    if (safeOverlays.length === 0) return []
    const sorted = [...safeOverlays].sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs)
    const groups: OverlayTimelineItem[][] = []
    let currentGroup: OverlayTimelineItem[] = [sorted[0]]
    let currentEnd = sorted[0].endMs

    for (let i = 1; i < sorted.length; i++) {
      const item = sorted[i]
      if (item.startMs <= currentEnd + OVERLAY_CLUSTER_GAP_MS) {
        currentGroup.push(item)
        if (item.endMs > currentEnd) currentEnd = item.endMs
      } else {
        groups.push(currentGroup)
        currentGroup = [item]
        currentEnd = item.endMs
      }
    }
    groups.push(currentGroup)

    return groups.map((items, idx) => {
      const startMs = items.reduce((min, it) => Math.min(min, it.startMs), items[0].startMs)
      const endMs = items.reduce((max, it) => Math.max(max, it.endMs), items[0].endMs)
      if (items.length === 1) {
        const single = items[0]
        return {
          id: `${single.kind}-${single.id}`,
          items,
          startMs,
          endMs,
          label: single.label,
          subType: single.subType,
          color: single.color,
          isMixed: false,
        }
      }
      const cats = new Set(items.map(getOverlayCategoryLabel))
      const isMixed = cats.size > 1
      const categoryLabel = isMixed ? 'Overlays' : Array.from(cats)[0]
      return {
        id: `cluster-${idx}-${items[0].id}`,
        items,
        startMs,
        endMs,
        label: `${categoryLabel} × ${items.length}`,
        subType: isMixed ? 'group' : items[0].subType,
        color: isMixed ? '#A855F7' : items[0].color,
        isMixed,
      }
    })
  }, [safeOverlays])

  const syncOverlaysScrollIndicators = useCallback(() => {
    const el = overlaysScrollRef.current
    if (!el) {
      setOverlaysScrollState({ canUp: false, canDown: false })
      return
    }
    const canUp = el.scrollTop > 2
    const canDown = el.scrollTop + el.clientHeight < el.scrollHeight - 2
    setOverlaysScrollState((prev) =>
      prev.canUp === canUp && prev.canDown === canDown ? prev : { canUp, canDown }
    )
  }, [])

  useEffect(() => {
    syncOverlaysScrollIndicators()
  }, [isOverlaysExpanded, overlayLanes.length, overlaysVisibleHeightPx, syncOverlaysScrollIndicators])

  const handleExpandToCluster = useCallback(
    (cluster: OverlayCollapsedCluster) => {
      const clusterKeys = new Set(cluster.items.map((it) => `${it.kind}:${it.id}`))
      let targetLaneIdx = overlayLanes.findIndex((lane) =>
        lane.items.some((it) => clusterKeys.has(`${it.kind}:${it.id}`))
      )
      if (targetLaneIdx < 0) targetLaneIdx = 0

      if (clusterFlashTimerRef.current !== null) {
        window.clearTimeout(clusterFlashTimerRef.current)
      }
      setHighlightedClusterKeys(clusterKeys)
      clusterFlashTimerRef.current = window.setTimeout(() => {
        setHighlightedClusterKeys(null)
        clusterFlashTimerRef.current = null
      }, 950)

      setOverlaysExpanded(true)
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const scrollEl = overlaysScrollRef.current
          if (scrollEl) {
            const topPx = targetLaneIdx * (OVERLAY_LANE_HEIGHT_PX + OVERLAY_LANE_GAP_PX)
            scrollEl.scrollTo({ top: topPx, behavior: 'smooth' })
          }
          overlaysTrackRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
        })
      })
    },
    [overlayLanes]
  )
  const safeCaptions = Array.isArray(captions) ? captions : []
  const selectedOverlayItem = useMemo(
    () =>
      selectedOverlay
        ? safeOverlays.find(
            (o) => o.kind === selectedOverlay.kind && o.id === selectedOverlay.id
          ) ?? null
        : null,
    [safeOverlays, selectedOverlay]
  )
  const selectedCaptionItem = useMemo(
    () =>
      selectedCaptionId
        ? safeCaptions.find((c) => c.id === selectedCaptionId) ?? null
        : null,
    [safeCaptions, selectedCaptionId]
  )

  // Compute waveform bar heights safely (try/catch + simulated fallback when silent/empty)
  const waveformData = useMemo(() => {
    const BAR_COUNT = Math.round(140 * timelineZoom)
    try {
      if (Array.isArray(rmsWindows) && rmsWindows.length > 0) {
        let peak = 0
        for (let i = 0; i < rmsWindows.length; i++) {
          const v = rmsWindows[i]
          if (Number.isFinite(v) && v > peak) peak = v
        }
        if (peak > 0.002) {
          const bars: number[] = []
          for (let b = 0; b < BAR_COUNT; b++) {
            const startIdx = Math.floor((b / BAR_COUNT) * rmsWindows.length)
            const endIdx = Math.max(
              startIdx + 1,
              Math.floor(((b + 1) / BAR_COUNT) * rmsWindows.length)
            )
            let maxVal = 0
            for (let k = startIdx; k < endIdx && k < rmsWindows.length; k++) {
              const v = rmsWindows[k]
              if (Number.isFinite(v) && v > maxVal) maxVal = v
            }
            const norm = Math.min(1, Math.max(0.06, Math.pow(maxVal / peak, 0.72)))
            bars.push(norm)
          }
          return { bars, isSimulated: false }
        }
      }
    } catch {
      // fall through cleanly to deterministic fallback
    }
    return {
      bars: generateFallbackWaveform(safeDuration, safeClicks, BAR_COUNT),
      isSimulated: true,
    }
  }, [rmsWindows, safeDuration, safeClicks, timelineZoom])

  const waveformBarsNode = useMemo(
    () =>
      waveformData.bars.map((amp, i) => {
        const isPeak = !waveformData.isSimulated && amp >= 0.62
        const isMid = !waveformData.isSimulated && amp >= 0.36 && amp < 0.62
        return (
          <div
            key={i}
            className="flex-1 flex items-center justify-center h-full pointer-events-none"
          >
            <div
              className={`w-full rounded-full ${
                waveformData.isSimulated
                  ? 'theme-waveform-bar-sim bg-slate-400/25'
                  : isPeak || isMid
                  ? 'theme-waveform-bar'
                  : 'bg-slate-400/35'
              }`}
              style={{
                height: `${Math.max(12, Math.round(amp * 86))}%`,
                ...(waveformData.isSimulated
                  ? {}
                  : isPeak
                  ? { background: 'linear-gradient(to bottom, var(--accent-light), var(--accent))' }
                  : isMid
                  ? { backgroundColor: 'var(--accent)', opacity: 0.7 }
                  : {}),
              }}
            />
          </div>
        )
      }),
    [waveformData]
  )

  // Signature 5C Luminous Blue-to-Cyan SVG Bezier Motion Curve geometry mapped 1:1 to zoom segments
  const zoomCurveModel = useMemo(() => {
    const H = ZOOM_LANE_HEIGHT_PX
    const Y_BASE = 50
    const ordered = orderedZoomSegments
    if (!ordered.length) {
      return {
        strokePath: `M 0 ${Y_BASE} L 1000 ${Y_BASE}`,
        fillPath: `M 0 ${Y_BASE} L 1000 ${Y_BASE} L 1000 ${H} L 0 ${H} Z`,
        nodes: [] as Array<{
          seg: ZoomSegment
          leftPct: number
          widthPct: number
          centerPct: number
          yPeakPx: number
          effStrength: string
        }>,
      }
    }

    const getPeakY = (seg: ZoomSegment) => {
      const s = seg.strength ?? globalZoomStrength
      const norm = Math.max(0, Math.min(1, (s - 1.2) / 1.6))
      return Math.round(35 - norm * 10) // 35..25
    }

    const mapped = ordered.map((seg, idx) => {
      const vIn = mapSourceToTimelineTime(seg.inStartMs, safeFreezes)
      const vHoldIn = mapSourceToTimelineTime(seg.holdStartMs, safeFreezes)
      const vHoldOut = mapSourceToTimelineTime(seg.holdEndMs, safeFreezes)
      const vOut = mapSourceToTimelineTime(seg.outEndMs, safeFreezes)

      const nextSeg = idx + 1 < ordered.length ? ordered[idx + 1] : null
      const nextVIn = nextSeg ? mapSourceToTimelineTime(nextSeg.inStartMs, safeFreezes) : safeDuration

      const x0 = Math.max(0, Math.min(996, (vIn / safeDuration) * 1000))
      const rawX3 = Math.max(x0 + 8, Math.min(1000, (vOut / safeDuration) * 1000))
      const maxX3 = nextSeg
        ? Math.max(x0 + 8, Math.min(1000, (nextVIn / safeDuration) * 1000 - 1))
        : 1000
      const x3 = Math.min(rawX3, maxX3)
      const span = Math.max(8, x3 - x0)

      let x1 = Math.max(x0 + span * 0.22, Math.min(x3 - span * 0.28, (vHoldIn / safeDuration) * 1000))
      let x2 = Math.max(x1, Math.min(x3 - span * 0.18, (vHoldOut / safeDuration) * 1000))
      if (x2 < x1) x2 = x1
      const yPeak = getPeakY(seg)
      const centerPct = ((x0 + x3) / 2 / 1000) * 100
      const leftPct = (x0 / 1000) * 100
      const widthPct = Math.max(0.8, ((x3 - x0) / 1000) * 100)
      const effStrength = (seg.strength ?? globalZoomStrength).toFixed(1)

      return { seg, x0, x1, x2, x3, yPeak, leftPct, widthPct, centerPct, effStrength }
    })

    let d = `M 0 ${Y_BASE}`
    let curX = 0
    let curY = Y_BASE

    for (let i = 0; i < mapped.length; i++) {
      const m = mapped[i]
      const prev = i > 0 ? mapped[i - 1] : null
      const connectedFromPrev =
        Boolean(connectZooms && autoZoomEnabled && prev) &&
        m.seg.inStartMs - prev!.seg.outEndMs <= CONNECT_ZOOMS_MAX_GAP_MS

      if (connectedFromPrev && prev) {
        const valleyX = (curX + m.x1) / 2
        const valleyY = Math.min(Y_BASE - 6, Math.max(prev.yPeak, m.yPeak) + 12)
        const c1x = curX + (valleyX - curX) * 0.45
        const c2x = curX + (valleyX - curX) * 0.55
        d += ` C ${c1x.toFixed(1)} ${curY}, ${c2x.toFixed(1)} ${valleyY}, ${valleyX.toFixed(1)} ${valleyY}`
        const u1x = valleyX + (m.x1 - valleyX) * 0.45
        const u2x = valleyX + (m.x1 - valleyX) * 0.55
        d += ` C ${u1x.toFixed(1)} ${valleyY}, ${u2x.toFixed(1)} ${m.yPeak}, ${m.x1.toFixed(1)} ${m.yPeak}`
      } else {
        if (m.x0 > curX) {
          d += ` L ${m.x0.toFixed(1)} ${Y_BASE}`
        }
        const cx1 = m.x0 + (m.x1 - m.x0) * 0.48
        const cx2 = m.x0 + (m.x1 - m.x0) * 0.52
        d += ` C ${cx1.toFixed(1)} ${Y_BASE}, ${cx2.toFixed(1)} ${m.yPeak}, ${m.x1.toFixed(1)} ${m.yPeak}`
      }

      if (m.x2 > m.x1 + 0.5) {
        d += ` L ${m.x2.toFixed(1)} ${m.yPeak}`
      }

      const next = i + 1 < mapped.length ? mapped[i + 1] : null
      const connectedToNext =
        Boolean(connectZooms && autoZoomEnabled && next) &&
        next!.seg.inStartMs - m.seg.outEndMs <= CONNECT_ZOOMS_MAX_GAP_MS

      if (connectedToNext) {
        curX = m.x2
        curY = m.yPeak
      } else {
        const ox1 = m.x2 + (m.x3 - m.x2) * 0.48
        const ox2 = m.x2 + (m.x3 - m.x2) * 0.52
        d += ` C ${ox1.toFixed(1)} ${m.yPeak}, ${ox2.toFixed(1)} ${Y_BASE}, ${m.x3.toFixed(1)} ${Y_BASE}`
        curX = m.x3
        curY = Y_BASE
      }
    }

    if (curX < 1000) {
      d += ` L 1000 ${Y_BASE}`
    }

    return {
      strokePath: d,
      fillPath: `${d} L 1000 ${H} L 0 ${H} Z`,
      nodes: mapped.map((m) => ({
        seg: m.seg,
        leftPct: m.leftPct,
        widthPct: m.widthPct,
        centerPct: m.centerPct,
        yPeakPx: m.yPeak,
        effStrength: m.effStrength,
      })),
    }
  }, [orderedZoomSegments, safeDuration, safeFreezes, globalZoomStrength, connectZooms, autoZoomEnabled])

  // Time ruler tick marks
  const rulerTicks = useMemo(() => {
    const approxTicks = Math.max(5, Math.min(20, Math.round(8 * timelineZoom)))
    const rawStep = safeDuration / approxTicks
    const niceSteps = [500, 1000, 2000, 5000, 10000, 15000, 30000, 60000]
    const stepMs = niceSteps.find((s) => s >= rawStep) ?? 60000
    const ticks: number[] = []
    for (let t = 0; t <= safeDuration; t += stepMs) {
      ticks.push(t)
    }
    return ticks
  }, [safeDuration, timelineZoom])

  const timeFromClientX = (clientX: number) => {
    const el = lanesRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)))
    return ratio * safeDuration
  }

  const handleZoomBlockPointerDown = (
    e: React.PointerEvent,
    seg: ZoomSegment,
    mode: 'move' | 'left' | 'right'
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    trySetPointerCapture(e.currentTarget, e.pointerId)
    zoomDragRef.current = {
      segId: seg.id,
      mode,
      startClientX: e.clientX,
      moved: false,
      orig: { ...seg, points: [...seg.points] },
    }
  }

  const handleZoomBlockPointerMove = (e: React.PointerEvent) => {
    const drag = zoomDragRef.current
    const el = lanesRef.current
    if (!drag || !el) return
    const dxPx = e.clientX - drag.startClientX
    if (Math.abs(dxPx) > 3) drag.moved = true
    if (!drag.moved) return

    const width = Math.max(1, el.getBoundingClientRect().width)
    const deltaMs = (dxPx / width) * safeSrcDuration
    const { orig } = drag
    const MIN_GAP_MS = 120
    const MIN_DURATION_MS = Math.min(650, safeSrcDuration)

    const neighbors = orderedZoomSegments.filter((s) => s.id !== orig.id)
    const origMid = (orig.inStartMs + orig.outEndMs) * 0.5
    let prevNeighbor: ZoomSegment | null = null
    let nextNeighbor: ZoomSegment | null = null
    for (const nb of neighbors) {
      const nbMid = (nb.inStartMs + nb.outEndMs) * 0.5
      if (nbMid <= origMid) prevNeighbor = nb
      else if (!nextNeighbor) nextNeighbor = nb
    }
    const minStartBound = prevNeighbor ? prevNeighbor.outEndMs + MIN_GAP_MS : 0
    const maxEndBound = nextNeighbor ? nextNeighbor.inStartMs - MIN_GAP_MS : safeSrcDuration

    if (drag.mode === 'move') {
      const span = Math.max(MIN_DURATION_MS, orig.outEndMs - orig.inStartMs)
      if (maxEndBound - minStartBound < span) return
      const maxStart = maxEndBound - span
      const newIn = Math.max(minStartBound, Math.min(maxStart, orig.inStartMs + deltaMs))
      const shift = newIn - orig.inStartMs
      const nextSeg: ZoomSegment = {
        ...orig,
        isManual: true,
        inStartMs: orig.inStartMs + shift,
        holdStartMs: orig.holdStartMs + shift,
        holdEndMs: orig.holdEndMs + shift,
        outEndMs: orig.outEndMs + shift,
        points: orig.points.map((p) => ({ ...p, ts: p.ts + shift })),
      }
      drag.lastSeg = nextSeg
      onUpdateZoomSegment(nextSeg, false)
    } else if (drag.mode === 'left') {
      const inDur = Math.max(180, orig.holdStartMs - orig.inStartMs)
      const maxInAllowed = orig.outEndMs - MIN_DURATION_MS
      if (minStartBound > maxInAllowed) return
      const newInStart = Math.max(minStartBound, Math.min(maxInAllowed, orig.inStartMs + deltaMs))
      const newSpan = orig.outEndMs - newInStart
      const newHoldStart = Math.min(
        orig.outEndMs - 260,
        Math.max(newInStart + Math.min(180, newSpan * 0.28), newInStart + inDur)
      )
      const newHoldEnd = Math.max(newHoldStart + 100, orig.holdEndMs)
      const nextSeg: ZoomSegment = {
        ...orig,
        isManual: true,
        inStartMs: newInStart,
        holdStartMs: newHoldStart,
        holdEndMs: Math.min(orig.outEndMs - 140, newHoldEnd),
      }
      drag.lastSeg = nextSeg
      onUpdateZoomSegment(nextSeg, false)
    } else if (drag.mode === 'right') {
      const outDur = Math.max(220, orig.outEndMs - orig.holdEndMs)
      const minOutAllowed = orig.inStartMs + MIN_DURATION_MS
      if (maxEndBound < minOutAllowed) return
      const newOutEnd = Math.min(maxEndBound, Math.max(minOutAllowed, orig.outEndMs + deltaMs))
      const newSpan = newOutEnd - orig.inStartMs
      const newHoldEnd = Math.max(
        orig.inStartMs + 260,
        Math.min(newOutEnd - Math.min(180, newSpan * 0.28), newOutEnd - outDur)
      )
      const newHoldStart = Math.min(newHoldEnd - 100, orig.holdStartMs)
      const nextSeg: ZoomSegment = {
        ...orig,
        isManual: true,
        holdStartMs: Math.max(orig.inStartMs + 140, newHoldStart),
        holdEndMs: newHoldEnd,
        outEndMs: newOutEnd,
      }
      drag.lastSeg = nextSeg
      onUpdateZoomSegment(nextSeg, false)
    }
  }

  const handleZoomBlockPointerUp = (e: React.PointerEvent, seg: ZoomSegment) => {
    const drag = zoomDragRef.current
    tryReleasePointerCapture(e.currentTarget, e.pointerId)
    if (!drag) return
    e.stopPropagation()
    const wasClick = !drag.moved
    const committedSeg = drag.lastSeg
    zoomDragRef.current = null
    if (wasClick) {
      setSelectedZoomId((prev) => (prev === seg.id ? null : seg.id))
      setSelectedClipId(null)
      setSelectedFreezeId(null)
      setSelectedMusic(false)
      onSelectOverlay?.(null)
      onSelectCaption?.(null)
    } else if (committedSeg) {
      onUpdateZoomSegment(committedSeg, true)
    }
  }

  const handleOverlayPillPointerDown = (
    e: React.PointerEvent,
    item: OverlayTimelineItem,
    mode: 'move' | 'left' | 'right'
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    trySetPointerCapture(e.currentTarget, e.pointerId)
    overlayDragRef.current = {
      ref: { kind: item.kind, id: item.id },
      mode,
      startClientX: e.clientX,
      moved: false,
      origStartMs: item.startMs,
      origEndMs: item.endMs,
      lastStartMs: item.startMs,
      lastEndMs: item.endMs,
    }
  }

  const handleOverlayPillPointerMove = (e: React.PointerEvent) => {
    const drag = overlayDragRef.current
    const el = lanesRef.current
    if (!drag || !el || !onUpdateOverlayTiming) return
    const dxPx = e.clientX - drag.startClientX
    if (Math.abs(dxPx) > 3) drag.moved = true
    if (!drag.moved) return

    const width = Math.max(1, el.getBoundingClientRect().width)
    const deltaMs = (dxPx / width) * safeDuration
    const MIN_SPAN = Math.min(250, safeDuration)

    let nextStart = drag.origStartMs
    let nextEnd = drag.origEndMs
    if (drag.mode === 'move') {
      const span = Math.max(MIN_SPAN, drag.origEndMs - drag.origStartMs)
      nextStart = Math.max(0, Math.min(safeDuration - span, drag.origStartMs + deltaMs))
      nextEnd = nextStart + span
    } else if (drag.mode === 'left') {
      nextStart = Math.max(0, Math.min(drag.origEndMs - MIN_SPAN, drag.origStartMs + deltaMs))
    } else {
      nextEnd = Math.min(safeDuration, Math.max(drag.origStartMs + MIN_SPAN, drag.origEndMs + deltaMs))
    }

    drag.lastStartMs = nextStart
    drag.lastEndMs = nextEnd
    onUpdateOverlayTiming(drag.ref, Math.round(nextStart), Math.round(nextEnd), false)
  }

  const handleOverlayPillPointerUp = (e: React.PointerEvent, item: OverlayTimelineItem) => {
    const drag = overlayDragRef.current
    tryReleasePointerCapture(e.currentTarget, e.pointerId)
    if (!drag) return
    e.stopPropagation()
    const wasClick = !drag.moved
    const finalStart = Math.round(drag.lastStartMs)
    const finalEnd = Math.round(drag.lastEndMs)
    overlayDragRef.current = null

    if (wasClick) {
      setSelectedZoomId(null)
      setSelectedClipId(null)
      setSelectedFreezeId(null)
      setSelectedMusic(false)
      onSelectCaption?.(null)
      onSelectOverlay?.({ kind: item.kind, id: item.id })
      const curPlayhead = livePlayheadMsRef.current
      if (curPlayhead < item.startMs || curPlayhead > item.endMs) {
        const targetSeek =
          item.startMs + Math.min(400, Math.max(80, (item.endMs - item.startMs) * 0.25))
        onSeek(targetSeek)
      }
    } else if (onUpdateOverlayTiming) {
      onUpdateOverlayTiming(drag.ref, finalStart, finalEnd, true)
    }
  }

  const handleCaptionPillPointerDown = (
    e: React.PointerEvent,
    cap: CaptionSegment,
    mode: 'move' | 'left' | 'right'
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    trySetPointerCapture(e.currentTarget, e.pointerId)
    captionDragRef.current = {
      orig: cap,
      mode,
      startClientX: e.clientX,
      moved: false,
      lastNext: cap,
    }
  }

  const handleCaptionPillPointerMove = (e: React.PointerEvent) => {
    const drag = captionDragRef.current
    const el = lanesRef.current
    if (!drag || !el || !onUpdateCaption) return
    const dxPx = e.clientX - drag.startClientX
    if (Math.abs(dxPx) > 3) drag.moved = true
    if (!drag.moved) return

    const width = Math.max(1, el.getBoundingClientRect().width)
    const deltaMs = (dxPx / width) * safeDuration
    const MIN_SPAN = Math.min(250, safeDuration)
    const { orig } = drag

    let nextStart = orig.startTime
    let nextEnd = orig.endTime
    if (drag.mode === 'move') {
      const span = Math.max(MIN_SPAN, orig.endTime - orig.startTime)
      nextStart = Math.max(0, Math.min(safeDuration - span, orig.startTime + deltaMs))
      nextEnd = nextStart + span
    } else if (drag.mode === 'left') {
      nextStart = Math.max(0, Math.min(orig.endTime - MIN_SPAN, orig.startTime + deltaMs))
    } else {
      nextEnd = Math.min(safeDuration, Math.max(orig.startTime + MIN_SPAN, orig.endTime + deltaMs))
    }

    const rescaled = rescaleCaptionSegment(orig, nextStart, nextEnd)
    drag.lastNext = rescaled
    onUpdateCaption(rescaled, false)
  }

  const handleCaptionPillPointerUp = (e: React.PointerEvent, cap: CaptionSegment) => {
    const drag = captionDragRef.current
    tryReleasePointerCapture(e.currentTarget, e.pointerId)
    if (!drag) return
    e.stopPropagation()
    const wasClick = !drag.moved
    const committed = drag.lastNext
    captionDragRef.current = null
    if (wasClick) {
      setSelectedZoomId(null)
      setSelectedClipId(null)
      setSelectedFreezeId(null)
      setSelectedMusic(false)
      onSelectOverlay?.(null)
      onSelectCaption?.(selectedCaptionId === cap.id ? null : cap.id)
      if (safeCurrentTime < cap.startTime || safeCurrentTime > cap.endTime) {
        onSeek(cap.startTime + Math.min(250, (cap.endTime - cap.startTime) * 0.2))
      }
    } else if (onUpdateCaption) {
      onUpdateCaption(committed, true)
    }
  }

  const handleFreezePillPointerDown = (
    e: React.PointerEvent,
    freeze: FreezeFrameItem,
    mode: 'move' | 'right'
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    trySetPointerCapture(e.currentTarget, e.pointerId)
    freezeDragRef.current = {
      orig: freeze,
      mode,
      startClientX: e.clientX,
      moved: false,
      lastNext: freeze,
    }
  }

  const handleFreezePillPointerMove = (e: React.PointerEvent) => {
    const drag = freezeDragRef.current
    const el = lanesRef.current
    if (!drag || !el || !onUpdateFreezeFrame) return
    const dxPx = e.clientX - drag.startClientX
    if (Math.abs(dxPx) > 3) drag.moved = true
    if (!drag.moved) return

    const width = Math.max(1, el.getBoundingClientRect().width)
    const deltaMs = (dxPx / width) * safeDuration
    const { orig } = drag
    const next: FreezeFrameItem =
      drag.mode === 'move'
        ? {
            ...orig,
            sourceMs: Math.max(0, Math.min(safeSrcDuration, orig.sourceMs + deltaMs)),
          }
        : {
            ...orig,
            durationMs: Math.max(500, Math.min(10000, Math.round((orig.durationMs + deltaMs) / 100) * 100)),
          }
    drag.lastNext = next
    onUpdateFreezeFrame(next, false)
  }

  const handleFreezePillPointerUp = (e: React.PointerEvent, freeze: FreezeFrameItem) => {
    const drag = freezeDragRef.current
    tryReleasePointerCapture(e.currentTarget, e.pointerId)
    if (!drag) return
    e.stopPropagation()
    const wasClick = !drag.moved
    const committed = drag.lastNext
    freezeDragRef.current = null
    if (wasClick) {
      setSelectedFreezeId((prev) => (prev === freeze.id ? null : freeze.id))
      setSelectedClipId(null)
      setSelectedZoomId(null)
      setSelectedMusic(false)
      onSelectOverlay?.(null)
      onSelectCaption?.(null)
      const vStart = mapSourceToTimelineTime(
        freeze.sourceMs,
        safeFreezes.filter((x) => x.id !== freeze.id && x.sourceMs <= freeze.sourceMs)
      )
      onSeek(vStart + Math.min(200, freeze.durationMs * 0.25))
    } else if (onUpdateFreezeFrame) {
      onUpdateFreezeFrame(committed, true)
    }
  }

  const handleMusicPillPointerDown = (
    e: React.PointerEvent,
    cfg: BackgroundMusicConfig,
    mode: 'move' | 'left' | 'right'
  ) => {
    if (e.button !== 0) return
    e.stopPropagation()
    trySetPointerCapture(e.currentTarget, e.pointerId)
    musicDragRef.current = {
      orig: cfg,
      mode,
      startClientX: e.clientX,
      moved: false,
      lastNext: cfg,
    }
  }

  const handleMusicPillPointerMove = (e: React.PointerEvent) => {
    const drag = musicDragRef.current
    const el = lanesRef.current
    if (!drag || !el || !onUpdateMusicConfig) return
    const dxPx = e.clientX - drag.startClientX
    if (Math.abs(dxPx) > 3) drag.moved = true
    if (!drag.moved) return

    const width = Math.max(1, el.getBoundingClientRect().width)
    const deltaMs = (dxPx / width) * safeDuration
    const { orig } = drag
    const origStart = Math.max(0, orig.startOffsetMs || 0)
    const origEnd = Math.min(safeDuration, orig.endOffsetMs ?? safeDuration)
    const MIN_SPAN = Math.min(500, safeDuration)

    let nextStart = origStart
    let nextEnd = origEnd
    if (drag.mode === 'move') {
      const span = Math.max(MIN_SPAN, origEnd - origStart)
      nextStart = Math.max(0, Math.min(safeDuration - span, origStart + deltaMs))
      nextEnd = nextStart + span
    } else if (drag.mode === 'left') {
      nextStart = Math.max(0, Math.min(origEnd - MIN_SPAN, origStart + deltaMs))
    } else {
      nextEnd = Math.min(safeDuration, Math.max(origStart + MIN_SPAN, origEnd + deltaMs))
    }
    const nextCfg: BackgroundMusicConfig = {
      ...orig,
      startOffsetMs: Math.round(nextStart),
      endOffsetMs: Math.round(nextEnd),
    }
    drag.lastNext = nextCfg
    onUpdateMusicConfig(nextCfg, false)
  }

  const handleMusicPillPointerUp = (e: React.PointerEvent) => {
    const drag = musicDragRef.current
    tryReleasePointerCapture(e.currentTarget, e.pointerId)
    if (!drag) return
    e.stopPropagation()
    const committed = drag.lastNext
    const moved = drag.moved
    musicDragRef.current = null
    if (!moved) {
      setSelectedMusic((v) => !v)
      setSelectedZoomId(null)
      setSelectedClipId(null)
      setSelectedFreezeId(null)
      onSelectOverlay?.(null)
      onSelectCaption?.(null)
    } else if (moved && onUpdateMusicConfig) {
      onUpdateMusicConfig(committed, true)
    }
  }

  const hasValidSelection = selection && selection.endMs - selection.startMs >= 150
  const hasAnyEdits =
    safeCuts.length > 0 || safeSpeedRanges.length > 0 || safeSplits.length > 0
  const canStepZoomOut = timelineZoom > 1.01
  const canStepZoomIn = timelineZoom < 3.99
  const hasSelectionToolbar = Boolean(
    selectedClip ||
      (!isNormalMode && selectedFreeze && onUpdateFreezeFrame && onDeleteFreezeFrame) ||
      (!isNormalMode && selectedZoomSeg) ||
      (!isNormalMode && selectedOverlayItem) ||
      selectedCaptionItem ||
      (selectedMusic && musicConfig && onRemoveMusic) ||
      hasValidSelection
  )

  const updateHoverGuideDom = useCallback(
    (clientX: number) => {
      const el = lanesRef.current
      const guide = hoverGuideRef.current
      if (!el || !guide) return
      if (playheadDragRef.current) {
        guide.style.opacity = '0'
        return
      }
      const rect = el.getBoundingClientRect()
      if (rect.width <= 1) return
      const px = Math.max(0, Math.min(rect.width, clientX - rect.left))
      const t = (px / rect.width) * safeDuration
      guide.style.transform = `translate3d(${px.toFixed(2)}px, 0, 0)`
      guide.style.opacity = '1'
      if (hoverTimeRef.current) {
        hoverTimeRef.current.textContent = formatMs(t)
      }
    },
    [safeDuration]
  )

  const hideHoverGuideDom = useCallback(() => {
    if (hoverGuideRef.current) {
      hoverGuideRef.current.style.opacity = '0'
    }
  }, [])

  return (
    <div
      style={{ height: `${timelineHeightPx}px` }}
      className="relative flex flex-col shrink-0 min-w-0 max-w-full select-none overflow-visible"
    >
      {/* Floating Contextual Inspector / Range Bar (Hovers Cleanly Above Capsule Without Shifting Layout) */}
      {hasSelectionToolbar && (
        <div className="animate-popover-enter-centered absolute -top-[34px] left-1/2 -translate-x-1/2 z-40 flex items-center gap-1.5 whitespace-nowrap max-w-[calc(100%-16px)] overflow-x-auto scrollbar-none">
          {/* Selected Split Clip Action */}
          {selectedClip && (
            <div className="timeline-5c-capsule !rounded-[10px] flex items-center gap-1.5 px-2.5 h-[28px] shadow-xl">
              <span className="text-[10.5px] font-mono tabular-nums text-[#F4F4F5]">
                Clip {formatMs(selectedClip.startMs)}–{formatMs(selectedClip.endMs)}
              </span>
              {selectedClip.isCut ? (
                <button
                  type="button"
                  onClick={() => {
                    onRestoreClip(selectedClip.cutId, selectedClip.cutReason)
                    setSelectedClipId(null)
                  }}
                  className="px-1.5 py-0.5 rounded-[5px] text-[10.5px] font-semibold bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] border border-[var(--accent-border)] text-[var(--accent-text)] flex items-center gap-1"
                >
                  <RotateCcw className="w-2.5 h-2.5" strokeWidth={1.75} />
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  disabled={track1Clips.filter((c) => !c.isCut).length <= 1}
                  onClick={() => {
                    onCutClip(selectedClip.startMs, selectedClip.endMs)
                    setSelectedClipId(null)
                  }}
                  title={
                    track1Clips.filter((c) => !c.isCut).length <= 1
                      ? 'Split clip first before cutting the sole remaining clip'
                      : 'Cut selected clip segment'
                  }
                  className="px-1.5 py-0.5 rounded-[5px] text-[10.5px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 disabled:opacity-40 disabled:cursor-not-allowed text-[#FF3B4E] flex items-center gap-1"
                >
                  <Trash2 className="w-2.5 h-2.5" strokeWidth={1.75} />
                  Delete Cut
                </button>
              )}
            </div>
          )}

          {/* Selected Freeze Frame Inspector */}
          {!isNormalMode && selectedFreeze && onUpdateFreezeFrame && onDeleteFreezeFrame && (
            <div className="timeline-5c-capsule !rounded-[10px] !border-[#22D3EE]/45 flex items-center gap-2 px-2.5 h-[28px] shadow-xl">
              <Snowflake className="w-3 h-3 text-[#22D3EE] shrink-0" />
              <span className="text-[10.5px] font-mono tabular-nums text-[#22D3EE]">
                {(selectedFreeze.durationMs / 1000).toFixed(1)}s
              </span>
              <StudioSlider
                compact
                min={500}
                max={10000}
                step={250}
                value={selectedFreeze.durationMs}
                snapPoints={[500, 2000, 5000, 7500, 10000]}
                onChange={(val) =>
                  onUpdateFreezeFrame(
                    { ...selectedFreeze, durationMs: Math.round(val) },
                    false
                  )
                }
                onCommit={(val) =>
                  onUpdateFreezeFrame(
                    { ...selectedFreeze, durationMs: Math.round(val) },
                    true
                  )
                }
                className="w-20"
                title="Adjust Freeze Frame Hold Duration (0.5s - 10s)"
                ariaLabel="Freeze Frame Hold Duration"
              />
              <button
                type="button"
                onClick={() =>
                  onUpdateFreezeFrame(
                    { ...selectedFreeze, slowZoomDrift: !selectedFreeze.slowZoomDrift },
                    true
                  )
                }
                className={`px-1.5 py-0.5 rounded-[4px] text-[10px] font-medium border transition-colors ${
                  selectedFreeze.slowZoomDrift
                    ? 'bg-[#22D3EE]/25 border-[#22D3EE] text-white'
                    : 'bg-[#0C0D10] border-white/[0.08] text-[#EBEBF5]/65'
                }`}
                title="Subtle 1.0x to 1.06x push-in during Freeze hold"
              >
                Slow Drift
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteFreezeFrame(selectedFreeze.id)
                  setSelectedFreezeId(null)
                }}
                className="p-0.5 rounded text-[#EBEBF5]/45 hover:text-[#FF3B4E]"
                title="Delete Freeze Frame"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          )}

          {/* Selected Zoom Block Inspector Popover */}
          {!isNormalMode && selectedZoomSeg && (() => {
            const val = selectedZoomSeg.strength ?? globalZoomStrength
            const durSec = Math.max(1.0, Math.min(3.5, clickZoomDurationMs / 1000))
            return (
              <div className="timeline-5c-capsule !rounded-[10px] !border-[var(--accent-border)] flex items-center gap-2 px-2.5 h-[28px] shadow-xl">
                <ZoomIn className="w-3 h-3 text-[var(--accent-text)] shrink-0" strokeWidth={1.75} />
                <span className="text-[10.5px] font-mono text-[var(--accent-text)] tabular-nums">
                  {val.toFixed(1)}x
                </span>
                <StudioSlider
                  compact
                  min={1.4}
                  max={2.8}
                  step={0.1}
                  value={Math.max(1.4, Math.min(2.8, val))}
                  snapPoints={[1.4, 1.8, 2.2, 2.8]}
                  onChange={(nextVal) =>
                    onUpdateZoomSegment(
                      {
                        ...selectedZoomSeg,
                        isManual: true,
                        strength: nextVal,
                      },
                      false
                    )
                  }
                  onCommit={(nextVal) =>
                    onUpdateZoomSegment(
                      { ...selectedZoomSeg, isManual: true, strength: nextVal },
                      true
                    )
                  }
                  className="w-20"
                  title="Adjust zoom strength for this click block"
                  ariaLabel="Zoom strength"
                />
                {onChangeClickZoomDurationMs && (
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-mono text-[#EBEBF5]/70 tabular-nums">
                      Dur {durSec.toFixed(2)}s
                    </span>
                    <StudioSlider
                      compact
                      min={1.0}
                      max={3.5}
                      step={0.05}
                      value={durSec}
                      snapPoints={[1.0, 1.8, 2.5, 3.5]}
                      onChange={(nextVal) =>
                        onChangeClickZoomDurationMs(Math.round(nextVal * 1000))
                      }
                      className="w-20"
                      title="Adjust click zoom duration"
                      ariaLabel="Click zoom duration"
                    />
                  </div>
                )}
                {onRegenerateSmartZooms && (
                  <button
                    type="button"
                    onClick={onRegenerateSmartZooms}
                    className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium bg-white/[0.12] hover:bg-white/[0.20] text-white"
                    title="Regenerate click zoom pills"
                  >
                    Regenerate
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onDeleteZoomSegment(selectedZoomSeg.id)
                    setSelectedZoomId(null)
                  }}
                  className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 text-[#FF3B4E]"
                  title="Delete zoom block"
                >
                  Delete
                </button>
              </div>
            )
          })()}

          {/* Selected Overlay / Annotation Quick Bar */}
          {!isNormalMode && selectedOverlayItem && (() => {
            const isBlur = selectedOverlayItem.kind === 'blur'
            const isAutoScanning = isBlur && autoDetectingBlurId === selectedOverlayItem.id
            const isAutoConfirmed = isBlur && autoDetectConfirmedBlurId === selectedOverlayItem.id
            return (
              <div className="timeline-5c-capsule !rounded-[10px] !border-[#2DD4BF]/45 flex items-center gap-1.5 px-2.5 h-[28px] shadow-xl">
                <span className="flex items-center gap-1.5 text-[10.5px] font-semibold text-[#F5F5F7]">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: selectedOverlayItem.color }}
                  />
                  <OverlayMiniIcon subType={selectedOverlayItem.subType} />
                  <span>{selectedOverlayItem.label}</span>
                </span>
                <span
                  className={`text-[10px] font-mono tabular-nums transition-colors flex items-center gap-1 ${
                    isAutoConfirmed ? 'text-[#34D399]' : 'text-[#8E929B]'
                  }`}
                >
                  {isAutoConfirmed && <Check className="w-2.5 h-2.5 text-[#34D399]" />}
                  {formatMs(selectedOverlayItem.startMs)}–{formatMs(selectedOverlayItem.endMs)}
                </span>
                {onUpdateOverlayTiming && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const minSpan = Math.min(250, safeDuration)
                        const playheadMs = Math.round(livePlayheadMsRef.current)
                        const nextStart = Math.max(0, Math.min(safeDuration - minSpan, playheadMs))
                        const nextEnd =
                          nextStart > selectedOverlayItem.endMs - minSpan
                            ? Math.min(
                                safeDuration,
                                Math.max(selectedOverlayItem.endMs, nextStart + 4000)
                              )
                            : selectedOverlayItem.endMs
                        onUpdateOverlayTiming(
                          { kind: selectedOverlayItem.kind, id: selectedOverlayItem.id },
                          Math.max(0, Math.min(nextStart, nextEnd - minSpan)),
                          nextEnd,
                          true
                        )
                      }}
                      className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium bg-white/[0.12] hover:bg-white/[0.20] text-white transition-colors"
                      title="Set overlay start time to current playhead"
                    >
                      Set Start
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const minSpan = Math.min(250, safeDuration)
                        const playheadMs = Math.round(livePlayheadMsRef.current)
                        const nextEnd = Math.max(minSpan, Math.min(safeDuration, playheadMs))
                        const nextStart =
                          nextEnd < selectedOverlayItem.startMs + minSpan
                            ? Math.max(0, nextEnd - 4000)
                            : selectedOverlayItem.startMs
                        onUpdateOverlayTiming(
                          { kind: selectedOverlayItem.kind, id: selectedOverlayItem.id },
                          Math.max(0, Math.min(nextStart, nextEnd - minSpan)),
                          nextEnd,
                          true
                        )
                      }}
                      className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium bg-white/[0.12] hover:bg-white/[0.20] text-white transition-colors"
                      title="Set overlay end time to current playhead"
                    >
                      Set End
                    </button>
                  </>
                )}
                {isBlur && onAutoDetectBlurRange && (
                  isAutoScanning ? (
                    <button
                      type="button"
                      onClick={() => onCancelAutoDetectBlur?.()}
                      className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[var(--accent-soft)] hover:bg-[#FF3B4E]/22 text-[var(--accent-text)] hover:text-[#FF3B4E] border border-[var(--accent-border)] flex items-center gap-1 transition-colors"
                      title="Click to cancel Auto-Detect scan"
                    >
                      <Loader2 className="w-2.5 h-2.5 animate-spin" />
                      <span>
                        Scanning{autoDetectProgressPct > 0 ? ` ${autoDetectProgressPct}%` : '…'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onAutoDetectBlurRange(selectedOverlayItem.id)}
                      className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-semibold bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent-text)] border border-[var(--accent-border)] flex items-center gap-1 transition-colors"
                      title="Auto-detect when this sensitive region appears and disappears"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-[var(--accent-text)]" />
                      <span>Auto</span>
                    </button>
                  )
                )}
                {onDeleteOverlay && (
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteOverlay({
                        kind: selectedOverlayItem.kind,
                        id: selectedOverlayItem.id,
                      })
                    }}
                    className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 text-[#FF3B4E] flex items-center gap-1"
                    title="Delete selected overlay (Delete)"
                  >
                    <Trash2 className="w-2.5 h-2.5" strokeWidth={1.75} />
                    Delete
                  </button>
                )}
              </div>
            )
          })()}

          {/* Selected Caption Quick Bar */}
          {selectedCaptionItem && (
            <div className="timeline-5c-capsule !rounded-[10px] !border-[#22D3EE]/40 flex items-center gap-2 px-2.5 h-[28px] shadow-xl">
              <span className="flex items-center gap-1 text-[10.5px] font-semibold text-[#22D3EE] max-w-[160px] truncate">
                <MessageSquareText className="w-3 h-3 shrink-0" />
                <span className="truncate">{selectedCaptionItem.text}</span>
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#8B8E98]">
                {formatMs(selectedCaptionItem.startTime)}–{formatMs(selectedCaptionItem.endTime)}
              </span>
              {onDeleteCaption && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCaption(selectedCaptionItem.id)
                    onSelectCaption?.(null)
                  }}
                  className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 text-[#FF3B4E] flex items-center gap-1"
                  title="Delete selected caption"
                >
                  <Trash2 className="w-2.5 h-2.5" strokeWidth={1.75} />
                  Delete
                </button>
              )}
            </div>
          )}

          {/* Selected Background Music Quick Bar */}
          {selectedMusic && musicConfig && onRemoveMusic && (
            <div className="timeline-5c-capsule !rounded-[10px] !border-[var(--accent-border)] flex items-center gap-2 px-2.5 h-[28px] shadow-xl">
              <span className="flex items-center gap-1 text-[10.5px] font-semibold text-[var(--accent-text)] max-w-[160px] truncate">
                <Music className="w-3 h-3 shrink-0" />
                <span className="truncate">{musicConfig.name}</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  onRemoveMusic()
                  setSelectedMusic(false)
                }}
                className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 text-[#FF3B4E] flex items-center gap-1"
                title="Remove background music (Delete)"
              >
                <Trash2 className="w-2.5 h-2.5" strokeWidth={1.75} />
                Delete
              </button>
            </div>
          )}

          {/* Range Mark & Speed Ramp */}
          {hasValidSelection && (
            <div className="timeline-5c-capsule !rounded-[10px] flex items-center gap-1 px-2.5 h-[28px] shadow-xl">
              <span className="text-[10px] font-mono tabular-nums text-[#EBEBF5]/75 mr-0.5">
                {formatMs(selection.startMs)}–{formatMs(selection.endMs)}
              </span>
              {SPEEDS.map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => onApplySpeed(sp)}
                  className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-white/[0.12] hover:bg-[var(--accent-soft-hover)] text-white transition-colors"
                >
                  {sp}x
                </button>
              ))}
              <button
                type="button"
                onClick={onCutSelection}
                className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-semibold bg-[#FF3B4E]/18 hover:bg-[#FF3B4E]/28 text-[#FF3B4E] transition-colors"
              >
                Cut
              </button>
              <button
                type="button"
                onClick={() => onSelectionChange(null)}
                className="px-1 text-[10px] text-[#8B8E98] hover:text-white"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      )}

      {/* Design 5C Detached Floating Smoked-Glass Transport Capsule (Centered Above Timeline Deck) */}
      <div
        onScroll={() => {
          if (addMenuOpen) setAddMenuOpen(false)
        }}
        className="timeline-5c-capsule h-[42px] px-2 mx-auto mb-2 flex items-center flex-nowrap gap-1.5 shrink-0 max-w-[calc(100%-16px)] overflow-x-auto scrollbar-none relative z-30"
      >
        {/* Left: Electric Blue Circular Play/Pause + Recessed Monospace Timecode */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            className="timeline-5c-play-btn w-7 h-7 rounded-full flex items-center justify-center active:scale-95 shrink-0"
          >
            {isPlaying ? (
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20">
                <rect x="5" y="4" width="3.5" height="12" rx="1" />
                <rect x="11.5" y="4" width="3.5" height="12" rx="1" />
              </svg>
            ) : (
              <svg className="w-3.5 h-3.5 translate-x-px" fill="currentColor" viewBox="0 0 20 20">
                <path d="M6.3 3.8A1 1 0 004.8 4.65v10.7a1 1 0 001.5.85l9.2-5.35a1 1 0 000-1.7L6.3 3.8z" />
              </svg>
            )}
          </button>

          <div className="timeline-5c-pill-well h-[26px] px-2 rounded-full text-[11.5px] font-mono tabular-nums flex items-center shrink-0 whitespace-nowrap">
            <span ref={timecodeCurRef} className="font-semibold">
              {formatMs(safeCurrentTime)}
            </span>
            <span className="opacity-55 mx-1">/</span>
            <span className="opacity-65">{formatMs(safeDuration)}</span>
            {Math.abs(safeEditedDuration - safeDuration) > 150 && (
              <span className="ml-2 pl-2 border-l border-white/[0.08] text-[10px] text-[#34D399] font-medium">
                Out {formatMs(safeEditedDuration)}
              </span>
            )}
          </div>
        </div>

        <div className="h-4 w-px bg-white/[0.09] shrink-0" />

        {/* Center-Left: Split [S], Freeze, + Add ⌄ */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSplitAtPlayhead(livePlayheadMsRef.current)}
            title="Split clip at playhead (S)"
            className="btn-studio-secondary h-[27px] px-2 !rounded-full text-[11.5px] whitespace-nowrap"
          >
            <Scissors className="w-3 h-3 text-current opacity-85" strokeWidth={1.75} />
            <span>Split</span>
            <kbd className="kbd-cap text-[9px] px-1 py-0 leading-[13px] !rounded-[4px]">S</kbd>
          </button>

          {!isNormalMode && onAddFreezeFrame && (
            <button
              type="button"
              onClick={() => onAddFreezeFrame(livePlayheadMsRef.current)}
              title="Insert 2.5s Freeze Frame at playhead"
              className="btn-studio-secondary h-[27px] px-2 !rounded-full text-[11.5px] whitespace-nowrap"
            >
              <Snowflake className="w-3 h-3 text-current opacity-85" strokeWidth={1.75} />
              <span>Freeze</span>
            </button>
          )}

          {!isNormalMode && (
            <div className="relative shrink-0" ref={addMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setContextMenu(null)
                  setAddMenuOpen((prev) => {
                    const next = !prev
                    if (next) {
                      const rect = addMenuRef.current?.getBoundingClientRect()
                      if (rect) {
                        setAddMenuPos({
                          left: Math.max(8, Math.min(rect.left, window.innerWidth - 216)),
                          bottom: window.innerHeight - rect.top + 8,
                        })
                      }
                    }
                    return next
                  })
                }}
                title="Add Zoom, Callouts, Spotlight, Blur, or Full Cam"
                className={`mac-popup-btn !h-[27px] px-2 !rounded-full text-[11.5px] whitespace-nowrap ${
                  addMenuOpen ? '!border-[var(--accent-border)] !bg-[var(--accent-soft)]' : ''
                }`}
              >
                <Plus className="w-3.5 h-3.5 text-current opacity-85" strokeWidth={2} />
                <span>Add</span>
                <ChevronDown className="w-3 h-3 opacity-65" />
              </button>
            </div>
          )}
        </div>

        {(onUndo || onRedo) && (
          <>
            <div className="h-4 w-px bg-white/[0.09] shrink-0" />
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  onUndo?.()
                }}
                disabled={!canUndo}
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                className="btn-studio-secondary w-[27px] h-[27px] !p-0 !rounded-full flex items-center justify-center shrink-0 disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <Undo2 className="w-[13px] h-[13px]" strokeWidth={1.8} />
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  onRedo?.()
                }}
                disabled={!canRedo}
                title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                aria-label="Redo"
                className="btn-studio-secondary w-[27px] h-[27px] !p-0 !rounded-full flex items-center justify-center shrink-0 disabled:opacity-35 disabled:cursor-not-allowed active:scale-95 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <Redo2 className="w-[13px] h-[13px]" strokeWidth={1.8} />
              </button>
            </div>
          </>
        )}

        <div className="h-4 w-px bg-white/[0.09] shrink-0" />

        {/* Right: Silence Toggle, Segmented 1x-4x Bar + Slim Timeline Zoom Slider */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={silenceCount === 0 && !silenceRemoved}
            onClick={onToggleSilenceRemoval}
            className={`h-[27px] px-2 rounded-full text-[11px] font-medium border flex items-center gap-1.5 whitespace-nowrap transition-all duration-150 active:scale-[0.97] ${
              silenceRemoved
                ? 'bg-[#34D399]/16 border-[#34D399]/45 text-[#34D399]'
                : silenceCount > 0
                ? 'bg-[#1B1D24] border-white/[0.12] text-[#F4F4F5] hover:bg-[#242731]'
                : 'btn-studio-secondary opacity-45 cursor-not-allowed'
            }`}
            title="Skip silent gaps > 1.5s without clicks"
          >
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                silenceRemoved
                  ? 'bg-[#34D399]'
                  : silenceCount > 0
                  ? 'bg-[#F59E0B]'
                  : 'bg-[#8E929B]/40'
              }`}
            />
            <span>
              {silenceRemoved
                ? `Silence Cut (${silenceCount})`
                : silenceCount > 0
                ? `Remove Silence (${silenceCount})`
                : 'No Silence'}
            </span>
          </button>

          {/* Segmented Timeline Scale Bar (1x | 1.5x | 2x | 4x) with Dynamic Accent Pill */}
          <div className="apple-segmented flex items-center gap-0.5 !h-[27px] !rounded-full px-1 shrink-0">
            {TIMELINE_ZOOM_LEVELS.map((z) => {
              const active = Math.abs(timelineZoom - z) < 0.08
              return (
                <button
                  key={z}
                  type="button"
                  onClick={() => setTimelineZoom(z)}
                  className={`px-1.5 py-0.5 rounded-full text-[10.5px] font-mono tabular-nums whitespace-nowrap transition-all duration-150 ${
                    active
                      ? 'timeline-5c-scale-active'
                      : 'text-[#8B8E98] hover:text-[#F4F4F6] border border-transparent'
                  }`}
                  title={`Zoom timeline ${z}x`}
                >
                  {z}x
                </button>
              )
            })}
          </div>

          {/* Compact Timeline Zoom (- / slim slider / + / Fit) */}
          <div className="timeline-5c-pill-well hidden xl:flex items-center gap-1 rounded-full px-1.5 h-[27px] shrink-0">
            <button
              type="button"
              disabled={!canStepZoomOut}
              onClick={() => setTimelineZoom((z) => Math.max(1, +(z - 0.5).toFixed(2)))}
              title="Zoom out timeline"
              className="p-0.5 rounded-full opacity-70 hover:opacity-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Minus className="w-2.5 h-2.5" strokeWidth={2.2} />
            </button>
            <StudioSlider
              compact
              min={1}
              max={4}
              step={0.25}
              value={timelineZoom}
              snapPoints={[1, 2, 3, 4]}
              onChange={(val) => setTimelineZoom(val)}
              ariaLabel="Timeline Zoom"
              className="w-14"
            />
            <button
              type="button"
              disabled={!canStepZoomIn}
              onClick={() => setTimelineZoom((z) => Math.min(4, +(z + 0.5).toFixed(2)))}
              title="Zoom in timeline"
              className="p-0.5 rounded-full opacity-70 hover:opacity-100 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Plus className="w-2.5 h-2.5" strokeWidth={2.2} />
            </button>
            {timelineZoom > 1.01 && (
              <button
                type="button"
                onClick={() => setTimelineZoom(1)}
                title="Fit timeline to view (1x)"
                className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium text-[var(--accent-text)] bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] flex items-center gap-0.5 transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-2.5 h-2.5" strokeWidth={2} />
                <span>Fit</span>
              </button>
            )}
          </div>

          {hasAnyEdits && (
            <button
              type="button"
              onClick={onClearEdits}
              className="btn-studio-secondary h-[27px] px-2 !rounded-full text-[11px] whitespace-nowrap"
              title="Reset all cuts, splits, and speed ramps"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Unclipped Fixed-Position + Add Popover Menu */}
      {!isNormalMode && addMenuOpen && addMenuPos && (
        <div
          ref={addMenuPopoverRef}
          style={{ left: `${addMenuPos.left}px`, bottom: `${addMenuPos.bottom}px` }}
          className="mac-menu animate-popover-enter fixed w-52 z-50"
        >
          <button
            type="button"
            onClick={() => {
              onAddZoomAtPlayhead(livePlayheadMsRef.current)
              setAddMenuOpen(false)
            }}
            className="mac-menu-item"
          >
            <span className="flex items-center gap-2">
              <ZoomIn className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>Zoom Block</span>
            </span>
          </button>
          {onStartCallout && (
            <>
              <button
                type="button"
                onClick={() => {
                  onStartCallout('arrow')
                  setAddMenuOpen(false)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Arrow Callout</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartCallout('ring')
                  setAddMenuOpen(false)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <CircleDot className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Highlight Ring</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onStartCallout('badge')
                  setAddMenuOpen(false)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Type className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Text Badge{calloutCount > 0 ? ` (${calloutCount})` : ''}</span>
                </span>
              </button>
            </>
          )}
          {onToggleSpotlightTool && (
            <button
              type="button"
              onClick={() => {
                onToggleSpotlightTool()
                setAddMenuOpen(false)
              }}
              className="mac-menu-item"
            >
              <span className="flex items-center gap-2">
                <Sun className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span>Spotlight Focus{spotlightCount > 0 ? ` (${spotlightCount})` : ''}</span>
              </span>
            </button>
          )}
          {onToggleBlurTool && (
            <button
              type="button"
              onClick={() => {
                onToggleBlurTool()
                setAddMenuOpen(false)
              }}
              className="mac-menu-item"
            >
              <span className="flex items-center gap-2">
                <Lock className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span>Privacy Blur{blurCount > 0 ? ` (${blurCount})` : ''}</span>
              </span>
            </button>
          )}
          {onAddFullCamAtPlayhead && hasWebcam && (
            <button
              type="button"
              onClick={() => {
                onAddFullCamAtPlayhead(livePlayheadMsRef.current)
                setAddMenuOpen(false)
              }}
              className="mac-menu-item"
            >
              <span className="flex items-center gap-2">
                <Video className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span>Full Cam</span>
              </span>
            </button>
          )}
          <div className="my-1 h-px bg-white/[0.08]" />
          {onAddFreezeFrame && (
            <button
              type="button"
              onClick={() => {
                onAddFreezeFrame(livePlayheadMsRef.current)
                setAddMenuOpen(false)
              }}
              className="mac-menu-item"
            >
              <span className="flex items-center gap-2">
                <Snowflake className="w-3.5 h-3.5 text-[#D4D4D8]" />
                <span>Freeze Frame</span>
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onSplitAtPlayhead(livePlayheadMsRef.current)
              setAddMenuOpen(false)
            }}
            className="mac-menu-item"
          >
            <span className="flex items-center gap-2">
              <Scissors className="w-3.5 h-3.5 text-[#D4D4D8]" />
              <span>Split at Playhead</span>
            </span>
            <kbd className="text-[10px] font-mono opacity-65">S</kbd>
          </button>
        </div>
      )}

      {/* Rounded Obsidian Timeline Deck */}
      <div className="theme-timeline timeline-5c-deck relative flex-1 min-h-0 flex flex-col overflow-visible">
        {/* Edge-to-Edge Top Splitter Resize Handle (Locked Preview Height: 215px - 330px) */}
        <div
          role="separator"
          aria-orientation="horizontal"
          title="Drag vertically to resize timeline · Double-click to reset height"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.stopPropagation()
            trySetPointerCapture(e.currentTarget, e.pointerId)
            resizeDragRef.current = { startY: e.clientY, startH: timelineHeightPx }
            setIsResizingTimeline(true)
          }}
          onPointerMove={(e) => {
            const drag = resizeDragRef.current
            if (!drag) return
            const deltaUp = drag.startY - e.clientY
            const next = Math.max(
              TIMELINE_MIN_HEIGHT_PX,
              Math.min(TIMELINE_MAX_HEIGHT_PX, Math.round(drag.startH + deltaUp))
            )
            setTimelineHeightPx(next)
          }}
          onPointerUp={(e) => {
            tryReleasePointerCapture(e.currentTarget, e.pointerId)
            resizeDragRef.current = null
            setIsResizingTimeline(false)
          }}
          onPointerCancel={() => {
            resizeDragRef.current = null
            setIsResizingTimeline(false)
          }}
          onDoubleClick={() => setTimelineHeightPx(TIMELINE_DEFAULT_HEIGHT_PX)}
          className="group/tlresize absolute -top-[4px] inset-x-0 h-[8px] flex items-center justify-center cursor-ns-resize z-40"
        >
          <div
            className={`theme-timeline-resize-bar ${isResizingTimeline ? 'is-resizing' : ''}`}
          />
        </div>

        {/* Multi-Track Stage: Fixed Left Track Headers + Scrollable Zoomable Magnetic Lanes */}
        <div
          onScroll={() => {
            if (contextMenu) setContextMenu(null)
          }}
          className="flex-1 min-h-0 overflow-auto rounded-[14px] timeline-slim-scroll relative"
        >
        <div
          className="flex min-w-full"
          style={{
            width: timelineZoom > 1 ? `calc(130px + (100% - 130px) * ${timelineZoom})` : '100%',
          }}
        >
        {/* Synchronized Track Headers Column (Sticky Left) */}
        <div className="mac-timeline-headers sticky left-0 z-30 w-[130px] min-w-[130px] shrink-0 flex flex-col px-2 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#8B8E98]">
          <div className="mac-timeline-ruler sticky top-0 z-40 h-[26px] -mx-2 px-2 flex items-center text-[10px] font-mono font-medium text-[#8B8E98]">
            TIMECODE
          </div>
          <div className="h-[44px] mt-1 flex items-center gap-1.5 text-[#EBEBF5]/80">
            <Film className="w-3 h-3 text-[var(--accent-text)] shrink-0" strokeWidth={1.65} />
            <span className="truncate">VIDEO</span>
          </div>
          {!isNormalMode && (
            <>
              <div className="h-[58px] flex items-center justify-between gap-1 text-[#EBEBF5]/80 mt-1 pr-0.5">
                <span className="flex items-center gap-1.5 min-w-0">
                  <Sparkles
                    className={`w-3 h-3 shrink-0 transition-colors ${
                      autoZoomEnabled ? 'text-[var(--accent-secondary)]' : 'text-[#8E929B]/55'
                    }`}
                    strokeWidth={1.65}
                  />
                  <span className="truncate">ZOOM</span>
                </span>
                {!autoZoomEnabled && (
                  <span
                    title="Auto-Zoom disabled in inspector"
                    className="text-[9.5px] font-mono px-1 rounded-[4px] bg-white/[0.07] text-[#8E929B] shrink-0 normal-case tracking-normal"
                  >
                    Off
                  </span>
                )}
              </div>
              <div
                style={{ height: `${overlaysVisibleHeightPx}px` }}
                className={`mt-1 flex flex-col transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  isOverlaysExpanded ? 'justify-start pt-1 gap-1' : 'justify-center'
                } text-[#EBEBF5]/80`}
              >
                {hasMultipleOverlayLanes ? (
                  <button
                    type="button"
                    onClick={() => setOverlaysExpanded((v) => !v)}
                    title={
                      isOverlaysExpanded
                        ? 'Collapse overlays into grouped single row'
                        : `Expand ${safeOverlays.length} overlays across ${overlayLanes.length} lanes`
                    }
                    className="w-full flex items-center justify-between gap-1 rounded-[5px] px-1 py-0.5 hover:bg-white/[0.07] hover:text-white transition-colors text-left active:scale-[0.98]"
                  >
                    <span className="flex items-center gap-1 min-w-0">
                      {isOverlaysExpanded ? (
                        <ChevronDown className="w-3 h-3 shrink-0 text-[#2DD4BF]" strokeWidth={2} />
                      ) : (
                        <ChevronRight className="w-3 h-3 shrink-0 text-[#2DD4BF]/80" strokeWidth={2} />
                      )}
                      <Layers className="w-3 h-3 text-[#2DD4BF] shrink-0" strokeWidth={1.65} />
                      <span className="whitespace-nowrap">OVERLAYS</span>
                    </span>
                    <span className="text-[9.5px] font-mono tabular-nums px-1 py-px rounded-[4px] bg-[#14B8A6]/18 border border-[#2DD4BF]/30 text-[#99F6E4] shrink-0 tracking-normal">
                      {safeOverlays.length}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-1">
                    <span className="flex items-center gap-1 min-w-0">
                      <Layers className="w-3 h-3 text-[#2DD4BF] shrink-0" strokeWidth={1.65} />
                      <span className="whitespace-nowrap">OVERLAYS</span>
                    </span>
                    {safeOverlays.length > 0 && (
                      <span className="text-[9.5px] font-mono tabular-nums px-1 py-px rounded-[4px] bg-[#14B8A6]/18 border border-[#2DD4BF]/30 text-[#99F6E4] shrink-0 tracking-normal">
                        {safeOverlays.length}
                      </span>
                    )}
                  </div>
                )}

                {isOverlaysExpanded && (
                  <button
                    type="button"
                    onClick={() => setOverlaysExpanded(false)}
                    title="Collapse Overlays back into one grouped row"
                    className="w-fit flex items-center gap-1 px-1.5 py-0.5 rounded-[5px] bg-white/[0.06] hover:bg-white/[0.11] border border-white/[0.08] text-[9.5px] font-medium normal-case tracking-normal text-[#8E929B] hover:text-white transition-colors"
                  >
                    <span>Collapse</span>
                    <span className="opacity-70 font-mono">({overlayLanes.length})</span>
                  </button>
                )}
              </div>
            </>
          )}
          {safeCaptions.length > 0 && (
            <div className="h-7 flex items-center gap-1.5 text-[#EBEBF5]/80 mt-1">
              <MessageSquareText className="w-3 h-3 text-[#D4D4D8] shrink-0" strokeWidth={1.65} />
              <span className="truncate">CAPTIONS</span>
            </div>
          )}
          <div className="h-[30px] flex items-center gap-1.5 text-[#EBEBF5]/80 mt-1">
            <Volume2 className="w-3 h-3 text-[var(--accent-text)] shrink-0" strokeWidth={1.65} />
            <span className="truncate">AUDIO</span>
          </div>
          {musicConfig && (
            <div className="h-7 flex items-center gap-1.5 text-[#EBEBF5]/80 mt-1">
              <Music className="w-3 h-3 text-[#D4D4D8] shrink-0" strokeWidth={1.65} />
              <span className="truncate">MUSIC</span>
            </div>
          )}
        </div>

        {/* Scrollable Multi-Track Magnetic Canvas */}
        <div className="flex-1 min-w-0 px-2 pb-1.5">
          <div
            ref={lanesRef}
            onPointerDownCapture={hideHoverGuideDom}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              hideHoverGuideDom()
              trySetPointerCapture(e.currentTarget, e.pointerId)
              const t = timeFromClientX(e.clientX)
              if (e.shiftKey) {
                setDragMode('select')
                selectAnchorRef.current = t
                onSelectionChange({ startMs: t, endMs: t })
              } else {
                setDragMode('seek')
                onSeek(t)
              }
            }}
            onPointerMove={(e) => {
              if (zoomDragRef.current) {
                hideHoverGuideDom()
                handleZoomBlockPointerMove(e)
                return
              }
              if (overlayDragRef.current) {
                hideHoverGuideDom()
                handleOverlayPillPointerMove(e)
                return
              }
              if (captionDragRef.current) {
                hideHoverGuideDom()
                handleCaptionPillPointerMove(e)
                return
              }
              if (freezeDragRef.current) {
                hideHoverGuideDom()
                handleFreezePillPointerMove(e)
                return
              }
              if (musicDragRef.current) {
                hideHoverGuideDom()
                handleMusicPillPointerMove(e)
                return
              }
              if (dragMode === 'none') {
                updateHoverGuideDom(e.clientX)
                return
              }
              hideHoverGuideDom()
              const t = timeFromClientX(e.clientX)
              if (dragMode === 'select') {
                const a = selectAnchorRef.current
                onSelectionChange({
                  startMs: Math.min(a, t),
                  endMs: Math.max(a, t),
                })
              } else {
                onSeek(t)
              }
            }}
            onPointerLeave={hideHoverGuideDom}
            onPointerUp={(e) => {
              tryReleasePointerCapture(e.currentTarget, e.pointerId)
              setDragMode('none')
              const down = clipDragDownRef.current
              clipDragDownRef.current = null
              if (down && Math.abs(e.clientX - down.x) <= 4) {
                setSelectedClipId((prev) => (prev === down.id ? null : down.id))
                setSelectedZoomId(null)
                setSelectedFreezeId(null)
                setSelectedMusic(false)
                onSelectOverlay?.(null)
                onSelectCaption?.(null)
              }
            }}
            onPointerCancel={cancelAllDrags}
            className="relative flex flex-col cursor-pointer"
          >
            {/* Sticky 26px Hairline NLE Time Ruler */}
            <div className="mac-timeline-ruler sticky top-0 z-20 -mx-2 px-2 h-[26px] text-[10px] font-mono tabular-nums text-[#8B8E98]">
              <div className="relative h-full w-full">
                {rulerTicks.map((t, idx) => {
                  const pct = (t / safeDuration) * 100
                  const nextTick = idx + 1 < rulerTicks.length ? rulerTicks[idx + 1] : null
                  return (
                    <div key={t}>
                      <div
                        className="absolute top-0 bottom-0 border-l border-white/[0.14] pl-1 flex items-center pointer-events-none"
                        style={{ left: `${pct}%` }}
                      >
                        {formatRulerTick(t)}
                      </div>
                      {nextTick !== null &&
                        [0.25, 0.5, 0.75].map((frac) => {
                          const subMs = t + (nextTick - t) * frac
                          if (subMs > safeDuration) return null
                          const subPct = (subMs / safeDuration) * 100
                          return (
                            <div
                              key={`${t}-${frac}`}
                              className="absolute bottom-0 h-1.5 border-l border-white/[0.08] pointer-events-none"
                              style={{ left: `${subPct}%` }}
                            />
                          )
                        })}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* TRACK 1: Real Asynchronous Thumbnail Filmstrip Video Clips, Freeze Frames & Markers */}
            <div className="theme-timeline-track relative h-[44px] rounded-[8px] border overflow-hidden mt-1">
              {/* Video Clips */}
              {track1Clips.map((clip) => {
                const vStart = mapSourceToTimelineTime(clip.startMs, safeFreezes)
                const vEnd = mapSourceToTimelineTime(
                  clip.endMs,
                  safeFreezes.filter((f) => f.sourceMs < clip.endMs)
                )
                const left = (vStart / safeDuration) * 100
                const width = Math.max(0.5, ((vEnd - vStart) / safeDuration) * 100)
                const isSelected = selectedClipId === clip.id
                const clipStartFrac = Math.max(0, Math.min(1, clip.startMs / safeSrcDuration))
                const clipEndFrac = Math.max(clipStartFrac, Math.min(1, clip.endMs / safeSrcDuration))
                const clipFrames =
                  filmstripFrames.length > 0
                    ? filmstripFrames.filter((_, idx) => {
                        const pos = (idx + 0.5) / filmstripFrames.length
                        return pos >= clipStartFrac - 0.04 && pos <= clipEndFrac + 0.04
                      })
                    : []
                const framesToShow =
                  clipFrames.length > 0
                    ? clipFrames
                    : filmstripFrames.length > 0
                    ? [
                        filmstripFrames[
                          Math.min(
                            filmstripFrames.length - 1,
                            Math.floor(clipStartFrac * filmstripFrames.length)
                          )
                        ],
                      ]
                    : []
                return (
                  <div
                    key={clip.id}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      clipDragDownRef.current = { id: clip.id, x: e.clientX }
                      if (!e.shiftKey) {
                        setSelectedZoomId(null)
                      }
                    }}
                    onContextMenu={(e) =>
                      openContextMenu(e, ({ x, y }) => ({
                        kind: 'clip',
                        x,
                        y,
                        clip,
                      }))
                    }
                    title={
                      clip.isCut
                        ? `Cut segment (${clip.cutReason ?? 'manual'}) — click to Restore`
                        : `Clip ${formatMs(clip.startMs)}–${formatMs(clip.endMs)} (${clip.speed}x) — click to Cut/Inspect`
                    }
                    style={{ left: `${left}%`, width: `${width}%` }}
                    className={`group/clip absolute top-0.5 bottom-0.5 rounded-[8px] border transition-all duration-150 flex flex-col justify-between overflow-hidden ${
                      clip.isCut
                        ? 'bg-[#FF3B4E]/14 border-[#FF3B4E]/40 opacity-55'
                        : isSelected
                        ? 'mac-nle-video-clip mac-nle-selected keep-white-text z-10'
                        : 'mac-nle-video-clip keep-white-text !border-[var(--accent-border-subtle)]'
                    }`}
                  >
                    {!clip.isCut ? (
                      <>
                        {/* Async Extracted Video Thumbnail Filmstrip Strip */}
                        {framesToShow.length > 0 ? (
                          <div className="absolute inset-0 flex overflow-hidden pointer-events-none brightness-[0.76]">
                            {framesToShow.map((src, fIdx) => (
                              <img
                                key={fIdx}
                                src={src}
                                alt=""
                                draggable={false}
                                className="flex-1 min-w-0 h-full object-cover border-r border-black/30 last:border-r-0"
                              />
                            ))}
                          </div>
                        ) : (
                          <div className="theme-filmstrip-grid absolute inset-0 opacity-20 pointer-events-none" />
                        )}
                        {/* Subtle Top Info Strip */}
                        <div className="relative z-10 h-[15px] w-full bg-gradient-to-b from-black/65 to-black/20 border-b border-white/[0.07] px-1.5 flex items-center justify-between gap-1 shrink-0">
                          <span className="text-[9.5px] font-medium text-white/90 truncate leading-none">
                            {videoClipTitle || 'Screen Recording'}
                          </span>
                          <span className="text-[9.5px] font-mono tabular-nums font-semibold text-[var(--accent-text)] shrink-0 leading-none">
                            {clip.speed > 1 ? `${clip.speed}x` : formatMs(clip.endMs - clip.startMs)}
                          </span>
                        </div>
                        <div className="pointer-events-none relative z-10 flex-1" />
                        <div className="pointer-events-none z-20 absolute left-0.5 top-1 bottom-1 w-[2.5px] rounded-full bg-white/70 opacity-0 group-hover/clip:opacity-100 transition-opacity duration-150" />
                        <div className="pointer-events-none z-20 absolute right-0.5 top-1 bottom-1 w-[2.5px] rounded-full bg-white/70 opacity-0 group-hover/clip:opacity-100 transition-opacity duration-150" />
                      </>
                    ) : (
                      <div className="flex-1 flex items-center px-1.5">
                        <span className="relative text-[9.5px] font-mono text-[#FF3B4E] line-through truncate">
                          Cut
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}

              {/* Freeze Frame Solid NLE Blocks on Track 1 (Advanced Mode only) */}
              {!isNormalMode && safeFreezes.map((frz, fIdx) => {
                const priorDur = safeFreezes
                  .slice(0, fIdx)
                  .reduce((acc, x) => acc + x.durationMs, 0)
                const vStart = frz.sourceMs + priorDur
                const width = Math.min(100, Math.max(1.6, (frz.durationMs / safeDuration) * 100))
                const left = Math.max(0, Math.min(100 - width, (vStart / safeDuration) * 100))
                const isSel = selectedFreezeId === frz.id
                return (
                  <div
                    key={frz.id}
                    onPointerDown={(e) => handleFreezePillPointerDown(e, frz, 'move')}
                    onPointerMove={handleFreezePillPointerMove}
                    onPointerUp={(e) => handleFreezePillPointerUp(e, frz)}
                    onPointerCancel={cancelAllDrags}
                    style={{ left: `${left}%`, width: `${width}%` }}
                    title={`Freeze Frame ${(frz.durationMs / 1000).toFixed(1)}s @ ${formatMs(frz.sourceMs)} — Drag to move, right edge to resize`}
                    className={`theme-freeze-pill keep-white-text absolute top-0.5 bottom-0.5 rounded-[5px] border flex items-center justify-center cursor-grab active:cursor-grabbing z-10 transition-colors bg-[#0E6E80] hover:bg-[#107E92] border-[#22D3EE]/55 ${
                      isSel ? 'mac-nle-selected' : ''
                    }`}
                  >
                    <span className="keep-white-text flex items-center gap-1 text-[10px] font-semibold !text-white pointer-events-none px-1.5 truncate">
                      <Snowflake className="w-2.5 h-2.5 shrink-0" />
                      <span className="font-mono tabular-nums">{(frz.durationMs / 1000).toFixed(1)}s</span>
                    </span>
                    <div
                      onPointerDown={(e) => handleFreezePillPointerDown(e, frz, 'right')}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-r-[5px]"
                    />
                  </div>
                )
              })}

              {/* Highlight Markers (M) */}
              {(markers || []).map((m, idx) => {
                const vMarkerMs = mapSourceToTimelineTime(m.ts, safeFreezes)
                const pct = Math.min(100, Math.max(0, (vMarkerMs / safeDuration) * 100))
                return (
                  <button
                    key={`m-${m.ts}-${idx}`}
                    type="button"
                    title={`Highlight Marker @ ${formatMs(m.ts)}`}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      e.stopPropagation()
                      onSeek(vMarkerMs)
                    }}
                    className="absolute top-0.5 -translate-x-1/2 w-2 h-2 rotate-45 bg-white/85 border border-[#090A0C]/80 hover:scale-125 transition-transform z-10"
                    style={{ left: `${pct}%` }}
                  />
                )
              })}

              {/* Keystroke subtle ticks */}
              {safeKeystrokes.map((k, idx) => {
                const vKeyMs = mapSourceToTimelineTime(k.ts, safeFreezes)
                const pct = Math.min(100, Math.max(0, (vKeyMs / safeDuration) * 100))
                return (
                  <div
                    key={`k-${k.ts}-${idx}`}
                    title={`${k.keys} @ ${formatMs(k.ts)}`}
                    className="absolute bottom-0.5 -translate-x-1/2 w-[3px] h-1.5 rounded-[1px] bg-white/75 pointer-events-none"
                    style={{ left: `${pct}%` }}
                  />
                )
              })}
            </div>

            {/* TRACK 2: Signature 5C Luminous Blue-to-Cyan SVG Bezier Motion Curve + Interactive Keyframe Nodes */}
            {!isNormalMode && (
            <div className="theme-timeline-track relative h-[58px] rounded-[8px] border overflow-hidden mt-1">
              {safeSegments.length === 0 && !autoZoomEnabled && (
                <div className="absolute inset-0 flex items-center justify-center text-[10.5px] text-[#8B8E98]/65 pointer-events-none z-10">
                  Auto-Zoom disabled in inspector
                </div>
              )}

              {/* Full-Width Continuous Bezier Motion Curve SVG */}
              <svg
                viewBox={`0 0 1000 ${ZOOM_LANE_HEIGHT_PX}`}
                preserveAspectRatio="none"
                className={`absolute inset-0 w-full h-full pointer-events-none transition-opacity duration-150 ${
                  autoZoomEnabled ? 'opacity-100' : 'opacity-30'
                }`}
              >
                <defs>
                  <linearGradient id="zoom5cStrokeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" style={{ stopColor: 'var(--accent)' }} />
                    <stop offset="50%" style={{ stopColor: 'var(--accent-secondary)' }} />
                    <stop offset="100%" style={{ stopColor: 'var(--accent-gradient-end)' }} />
                  </linearGradient>
                  <linearGradient id="zoom5cFillGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" style={{ stopColor: 'var(--accent)', stopOpacity: 0.24 }} />
                    <stop offset="60%" style={{ stopColor: 'var(--accent-gradient-end)', stopOpacity: 0.10 }} />
                    <stop offset="100%" style={{ stopColor: 'var(--accent)', stopOpacity: 0 }} />
                  </linearGradient>
                </defs>
                <path d={zoomCurveModel.fillPath} fill="url(#zoom5cFillGrad)" />
                <path
                  d={zoomCurveModel.strokePath}
                  fill="none"
                  stroke="url(#zoom5cStrokeGrad)"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className="zoom-curve-stroke"
                />
              </svg>

              {/* Interactive Zoom Segment Hitboxes, Peak Nodes, Floating Pills & Trim Handles */}
              {zoomCurveModel.nodes.map(({ seg, leftPct, widthPct, effStrength }) => {
                const isSel = selectedZoomId === seg.id
                return (
                  <div
                    key={seg.id}
                    onPointerDown={(e) => handleZoomBlockPointerDown(e, seg, 'move')}
                    onPointerMove={handleZoomBlockPointerMove}
                    onPointerUp={(e) => handleZoomBlockPointerUp(e, seg)}
                    onPointerCancel={cancelAllDrags}
                    onContextMenu={(e) =>
                      openContextMenu(e, ({ x, y }) => ({
                        kind: 'zoom',
                        x,
                        y,
                        seg,
                      }))
                    }
                    style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                    title={`Zoom ${effStrength}x — Drag to move, edges to resize, right-click for options`}
                    className={`group/zoom absolute inset-y-0 cursor-grab active:cursor-grabbing ${
                      !autoZoomEnabled ? 'opacity-40' : ''
                    } ${isSel ? 'z-20' : 'z-10'}`}
                  >
                    {/* Subtle Left/Right Trim Edge Handles Revealed on Hover */}
                    <div
                      onPointerDown={(e) => handleZoomBlockPointerDown(e, seg, 'left')}
                      title="Drag to trim zoom start"
                      className="absolute left-0 top-1 bottom-1 w-2.5 cursor-ew-resize flex items-center justify-center z-20 opacity-0 group-hover/zoom:opacity-100 transition-opacity duration-150"
                    >
                      <span
                        style={{ backgroundColor: 'var(--accent-secondary)' }}
                        className="w-[2px] h-6 rounded-full opacity-80 pointer-events-none"
                      />
                    </div>
                    <div
                      onPointerDown={(e) => handleZoomBlockPointerDown(e, seg, 'right')}
                      title="Drag to trim zoom end"
                      className="absolute right-0 top-1 bottom-1 w-2.5 cursor-ew-resize flex items-center justify-center z-20 opacity-0 group-hover/zoom:opacity-100 transition-opacity duration-150"
                    >
                      <span
                        style={{ backgroundColor: 'var(--accent-secondary)' }}
                        className="w-[2px] h-6 rounded-full opacity-80 pointer-events-none"
                      />
                    </div>
                  </div>
                )
              })}

              {/* Peak Keyframe Nodes, Vertical Dashed Guides & Floating Magnification Pills (Positioned at Exact Center%) */}
              {zoomCurveModel.nodes.map(({ seg, centerPct, yPeakPx, effStrength }) => {
                const isSel = selectedZoomId === seg.id
                const pillTopPx = Math.max(2, yPeakPx - 21)
                return (
                  <div
                    key={`node-${seg.id}`}
                    style={{ left: `${centerPct}%` }}
                    className={`absolute top-0 bottom-0 -translate-x-1/2 pointer-events-none ${
                      !autoZoomEnabled ? 'opacity-40' : ''
                    } ${isSel ? 'z-20' : 'z-10'}`}
                  >
                    {/* Vertical Dashed Hairline from Node to Bottom */}
                    <div
                      style={{ top: `${yPeakPx}px`, borderColor: 'var(--accent-border)' }}
                      className="absolute bottom-1 left-1/2 -translate-x-1/2 w-px border-l border-dashed opacity-75"
                    />
                    {/* Floating Magnification Pill Above Node */}
                    <button
                      type="button"
                      onPointerDown={(e) => handleZoomBlockPointerDown(e, seg, 'move')}
                      onPointerMove={handleZoomBlockPointerMove}
                      onPointerUp={(e) => handleZoomBlockPointerUp(e, seg)}
                      onPointerCancel={cancelAllDrags}
                      onContextMenu={(e) =>
                        openContextMenu(e, ({ x, y }) => ({
                          kind: 'zoom',
                          x,
                          y,
                          seg,
                        }))
                      }
                      style={{ top: `${pillTopPx}px` }}
                      title={`Zoom ${effStrength}x — Click to select, drag to move`}
                      className={`zoom-peak-pill pointer-events-auto absolute left-1/2 -translate-x-1/2 h-[16px] px-1.5 rounded-[5px] text-[10px] font-mono tabular-nums font-semibold leading-none flex items-center justify-center whitespace-nowrap cursor-grab active:cursor-grabbing ${
                        isSel ? 'is-selected' : ''
                      }`}
                    >
                      {effStrength}x
                    </button>
                    {/* Circular Keyframe Dot on Curve Peak */}
                    <div
                      style={{ top: `${yPeakPx}px` }}
                      className={`zoom-peak-node absolute left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full ${
                        isSel ? 'is-selected scale-125' : ''
                      }`}
                    />
                  </div>
                )
              })}
            </div>
            )}

            {/* TRACK 3: Unified Overlays & Live Annotations Track (Collapsible Single Row / Scrollable Packed NLE Lanes) */}
            {!isNormalMode && (
              <div
                ref={overlaysTrackRef}
                style={{ height: `${overlaysVisibleHeightPx}px` }}
                className="theme-timeline-track relative rounded-[5px] border overflow-hidden mt-1 transition-[height] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
              >
                {safeOverlays.length === 0 ? (
                  <div className="absolute inset-0 flex items-center justify-center text-[10.5px] text-[#8B8E98]/60 pointer-events-none">
                    Add blur, arrows, badges, or Ctrl+D live drawings
                  </div>
                ) : !isOverlaysExpanded ? (
                  <div key="ov-collapsed" className="relative w-full h-full animate-tab-enter">
                    {overlayCollapsedClusters.map((cluster) => {
                      const rawLeft = Math.min(100, Math.max(0, (cluster.startMs / safeDuration) * 100))
                      const right = Math.min(
                        100,
                        Math.max(rawLeft, (cluster.endMs / safeDuration) * 100)
                      )
                      const width = Math.min(100, Math.max(1.5, right - rawLeft))
                      const left = Math.max(0, Math.min(100 - width, rawLeft))

                      if (cluster.items.length === 1) {
                        const item = cluster.items[0]
                        const isSel =
                          selectedOverlay?.kind === item.kind && selectedOverlay?.id === item.id
                        const durLabel = `${((item.endMs - item.startMs) / 1000).toFixed(1)}s`
                        const nleColors = getNleOverlayColors(item.kind)
                        return (
                          <div
                            key={`${item.kind}-${item.id}`}
                            onPointerDown={(e) => handleOverlayPillPointerDown(e, item, 'move')}
                            onPointerMove={handleOverlayPillPointerMove}
                            onPointerUp={(e) => handleOverlayPillPointerUp(e, item)}
                            onPointerCancel={cancelAllDrags}
                            onContextMenu={(e) =>
                              openContextMenu(e, ({ x, y }) => ({
                                kind: 'overlay',
                                x,
                                y,
                                item,
                              }))
                            }
                            style={{
                              left: `${left}%`,
                              width: `${width}%`,
                              backgroundColor: nleColors.bg,
                              borderColor: isSel ? '#FFFFFF' : nleColors.border,
                            }}
                            title={`${item.label} (${formatMs(item.startMs)}–${formatMs(item.endMs)} · ${durLabel}) — Click to select, drag to move, right-click for options`}
                            className={`group/ov mac-nle-overlay-clip keep-white-text absolute top-0.5 bottom-0.5 rounded-[6px] border flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing transition-all duration-150 ${
                              isSel ? 'mac-nle-selected z-10' : ''
                            }`}
                          >
                            <div
                              onPointerDown={(e) => handleOverlayPillPointerDown(e, item, 'left')}
                              className="absolute left-0 top-0 bottom-0 w-2 max-w-[30%] cursor-ew-resize hover:bg-white/25 rounded-l-[5px] z-10 flex items-center justify-center"
                              title="Drag to adjust start time"
                            >
                              <span className="w-[2px] h-2.5 rounded-full bg-white/85 opacity-0 group-hover/ov:opacity-100 transition-opacity duration-150 pointer-events-none" />
                            </div>
                            <span className="keep-white-text flex items-center gap-1 text-[10px] font-medium text-white pointer-events-none px-2 truncate">
                              <OverlayMiniIcon subType={item.subType} />
                              <span className="truncate">{item.label}</span>
                              {isSel && (
                                <span className="font-mono tabular-nums text-[9px] text-white/80 ml-0.5">
                                  {durLabel}
                                </span>
                              )}
                            </span>
                            <div
                              onPointerDown={(e) => handleOverlayPillPointerDown(e, item, 'right')}
                              className="absolute right-0 top-0 bottom-0 w-2 max-w-[30%] cursor-ew-resize hover:bg-white/25 rounded-r-[5px] z-10 flex items-center justify-center"
                              title="Drag to adjust end time"
                            >
                              <span className="w-[2px] h-2.5 rounded-full bg-white/85 opacity-0 group-hover/ov:opacity-100 transition-opacity duration-150 pointer-events-none" />
                            </div>
                          </div>
                        )
                      }

                      const containsSelected = cluster.items.some(
                        (it) => selectedOverlay?.kind === it.kind && selectedOverlay?.id === it.id
                      )
                      const durLabel = `${((cluster.endMs - cluster.startMs) / 1000).toFixed(1)}s`
                      return (
                        <div
                          key={cluster.id}
                          role="button"
                          tabIndex={0}
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation()
                            handleExpandToCluster(cluster)
                          }}
                          onContextMenu={(e) =>
                            openContextMenu(e, ({ x, y }) => ({
                              kind: 'overlay-group',
                              x,
                              y,
                              cluster,
                            }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              e.stopPropagation()
                              handleExpandToCluster(cluster)
                            }
                          }}
                          style={{
                            left: `${left}%`,
                            width: `${width}%`,
                          }}
                          title={`${cluster.label} (${formatMs(cluster.startMs)}–${formatMs(cluster.endMs)} · ${durLabel}) — Click to expand and edit individual overlays`}
                          className={`theme-overlay-group-pill bento-overlay-group-pill absolute top-0.5 bottom-1 rounded-[6px] flex items-center justify-center gap-1 cursor-pointer transition-all duration-150 hover:brightness-110 active:scale-[0.99] ${
                            containsSelected ? 'mac-nle-selected z-10' : ''
                          }`}
                        >
                          <span className="flex items-center gap-1 text-[10px] font-semibold pointer-events-none px-2 truncate">
                            {cluster.isMixed ? (
                              <Layers className="w-2.5 h-2.5 shrink-0" strokeWidth={2} />
                            ) : (
                              <OverlayMiniIcon subType={cluster.subType} />
                            )}
                            <span className="truncate">{cluster.label}</span>
                            <ChevronRight className="w-2.5 h-2.5 shrink-0 opacity-80" strokeWidth={2} />
                          </span>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div key="ov-expanded" className="w-full h-full animate-tab-enter">
                    <div
                      ref={overlaysScrollRef}
                      onScroll={syncOverlaysScrollIndicators}
                      onPointerDown={(e) => {
                        const el = e.currentTarget
                        const rect = el.getBoundingClientRect()
                        if (e.clientX >= rect.left + el.clientWidth) {
                          e.stopPropagation()
                        }
                      }}
                      className={`h-full w-full ${
                        overlaysHasVerticalOverflow ? 'overflow-y-auto' : 'overflow-y-hidden'
                      } overflow-x-hidden timeline-slim-scroll py-1 px-0.5 flex flex-col gap-[3px]`}
                    >
                      {overlayLanes.map((lane, laneIdx) => (
                        <div
                          key={`${lane.kind}-${laneIdx}`}
                          className="theme-overlay-lane-rail relative w-full h-[22px] shrink-0"
                        >
                          {lane.items.map((item) => {
                            const rawLeft = Math.min(
                              100,
                              Math.max(0, (item.startMs / safeDuration) * 100)
                            )
                            const right = Math.min(
                              100,
                              Math.max(rawLeft, (item.endMs / safeDuration) * 100)
                            )
                            const width = Math.min(100, Math.max(1.5, right - rawLeft))
                            const left = Math.max(0, Math.min(100 - width, rawLeft))
                            const isSel =
                              selectedOverlay?.kind === item.kind && selectedOverlay?.id === item.id
                            const isFlashing = highlightedClusterKeys?.has(`${item.kind}:${item.id}`)
                            const durLabel = `${((item.endMs - item.startMs) / 1000).toFixed(1)}s`
                            const nleColors = getNleOverlayColors(item.kind)
                            return (
                              <div
                                key={`${item.kind}-${item.id}`}
                                onPointerDown={(e) => handleOverlayPillPointerDown(e, item, 'move')}
                                onPointerMove={handleOverlayPillPointerMove}
                                onPointerUp={(e) => handleOverlayPillPointerUp(e, item)}
                                onPointerCancel={cancelAllDrags}
                                onContextMenu={(e) =>
                                  openContextMenu(e, ({ x, y }) => ({
                                    kind: 'overlay',
                                    x,
                                    y,
                                    item,
                                  }))
                                }
                                style={{
                                  left: `${left}%`,
                                  width: `${width}%`,
                                  backgroundColor: nleColors.bg,
                                  borderColor: isSel ? '#FFFFFF' : nleColors.border,
                                }}
                                title={`${item.label} (${formatMs(item.startMs)}–${formatMs(item.endMs)} · ${durLabel}) — Click to select, drag to move, right-click for options`}
                                className={`group/ov mac-nle-overlay-clip keep-white-text absolute top-0 bottom-0 rounded-[6px] border flex items-center justify-center gap-1 cursor-grab active:cursor-grabbing transition-all duration-150 ${
                                  isSel ? 'mac-nle-selected z-10' : ''
                                } ${isFlashing ? 'theme-overlay-cluster-flash' : ''}`}
                              >
                                <div
                                  onPointerDown={(e) =>
                                    handleOverlayPillPointerDown(e, item, 'left')
                                  }
                                  className="absolute left-0 top-0 bottom-0 w-2 max-w-[30%] cursor-ew-resize hover:bg-white/25 rounded-l-[5px] z-10 flex items-center justify-center"
                                  title="Drag to adjust start time"
                                >
                                  <span className="w-[2px] h-2 rounded-full bg-white/85 opacity-0 group-hover/ov:opacity-100 transition-opacity duration-150 pointer-events-none" />
                                </div>
                                <span className="keep-white-text flex items-center gap-1 text-[10px] font-medium text-white pointer-events-none px-2 truncate">
                                  <OverlayMiniIcon subType={item.subType} />
                                  <span className="truncate">{item.label}</span>
                                  {isSel && (
                                    <span className="font-mono tabular-nums text-[9px] text-white/80 ml-0.5">
                                      {durLabel}
                                    </span>
                                  )}
                                </span>
                                <div
                                  onPointerDown={(e) =>
                                    handleOverlayPillPointerDown(e, item, 'right')
                                  }
                                  className="absolute right-0 top-0 bottom-0 w-2 max-w-[30%] cursor-ew-resize hover:bg-white/25 rounded-r-[5px] z-10 flex items-center justify-center"
                                  title="Drag to adjust end time"
                                >
                                  <span className="w-[2px] h-2 rounded-full bg-white/85 opacity-0 group-hover/ov:opacity-100 transition-opacity duration-150 pointer-events-none" />
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      ))}
                    </div>

                    {overlaysHasVerticalOverflow && overlaysScrollState.canUp && (
                      <div className="theme-overlays-fade-top pointer-events-none absolute inset-x-0 top-0 h-3 z-20" />
                    )}
                    {overlaysHasVerticalOverflow && overlaysScrollState.canDown && (
                      <div className="theme-overlays-fade-bottom pointer-events-none absolute inset-x-0 bottom-0 h-5 z-20 flex items-end justify-center pb-0.5">
                        <ChevronDown className="w-3 h-3 text-white" strokeWidth={2} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TRACK 3.5: Synced Captions NLE Track (shown when captions exist) */}
            {safeCaptions.length > 0 && (
              <div className="theme-timeline-track relative h-7 rounded-[5px] border overflow-hidden mt-1">
                {safeCaptions.map((cap) => {
                  const rawLeft = Math.min(100, Math.max(0, (cap.startTime / safeDuration) * 100))
                  const right = Math.min(100, Math.max(rawLeft, (cap.endTime / safeDuration) * 100))
                  const width = Math.min(100, Math.max(1.5, right - rawLeft))
                  const left = Math.max(0, Math.min(100 - width, rawLeft))
                  const isSel = selectedCaptionId === cap.id
                  return (
                    <div
                      key={cap.id}
                      onPointerDown={(e) => handleCaptionPillPointerDown(e, cap, 'move')}
                      onPointerMove={handleCaptionPillPointerMove}
                      onPointerUp={(e) => handleCaptionPillPointerUp(e, cap)}
                      onPointerCancel={cancelAllDrags}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${cap.text} (${formatMs(cap.startTime)}–${formatMs(cap.endTime)})`}
                      className={`mac-nle-overlay-clip keep-white-text absolute top-0.5 bottom-0.5 rounded-[5px] border flex items-center justify-center cursor-grab active:cursor-grabbing transition-colors bg-[#1D5B66] hover:bg-[#236E7A] border-[#2E8E9E]/75 ${
                        isSel ? 'mac-nle-selected z-10' : ''
                      }`}
                    >
                      <div
                        onPointerDown={(e) => handleCaptionPillPointerDown(e, cap, 'left')}
                        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-l-[5px]"
                      />
                      <span className="keep-white-text text-[10px] font-medium text-white pointer-events-none px-2 truncate">
                        {cap.text}
                      </span>
                      <div
                        onPointerDown={(e) => handleCaptionPillPointerDown(e, cap, 'right')}
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-r-[5px]"
                      />
                    </div>
                  )
                })}
              </div>
            )}

            {/* TRACK 4: Peak-Illuminated Audio Waveform Micro-Bar Lane */}
            <div className="mac-nle-audio-lane relative h-[30px] rounded-[8px] border overflow-hidden mt-1 flex items-center px-1 gap-[1.5px]">
              {waveformBarsNode}

              {/* Cut overlays on Audio Track */}
              {safeCuts.map((c) => {
                const vStart = mapSourceToTimelineTime(c.startMs, safeFreezes)
                const vEnd = mapSourceToTimelineTime(
                  c.endMs,
                  safeFreezes.filter((f) => f.sourceMs < c.endMs)
                )
                const left = Math.min(100, Math.max(0, (vStart / safeDuration) * 100))
                const right = Math.min(100, Math.max(left, (vEnd / safeDuration) * 100))
                return (
                  <div
                    key={`aud-cut-${c.id}`}
                    className="absolute top-0 bottom-0 bg-[#FF3B4E]/22 border-x border-[#FF3B4E]/55 pointer-events-none"
                    style={{ left: `${left}%`, width: `${right - left}%` }}
                  />
                )
              })}
            </div>

            {/* TRACK 5: Background Music NLE Block (Trim & Drag Start/End Offset) */}
            {musicConfig && (
              <div className="theme-timeline-track relative h-7 rounded-[5px] border overflow-hidden mt-1">
                {(() => {
                  const mStart = Math.max(0, musicConfig.startOffsetMs || 0)
                  const mEnd = Math.min(safeDuration, musicConfig.endOffsetMs ?? safeDuration)
                  const rawLeft = Math.min(100, Math.max(0, (mStart / safeDuration) * 100))
                  const width = Math.min(100, Math.max(2, ((mEnd - mStart) / safeDuration) * 100))
                  const left = Math.max(0, Math.min(100 - width, rawLeft))
                  const bars = musicConfig.miniBars ?? []
                  return (
                    <div
                      onPointerDown={(e) => handleMusicPillPointerDown(e, musicConfig, 'move')}
                      onPointerMove={handleMusicPillPointerMove}
                      onPointerUp={handleMusicPillPointerUp}
                      onPointerCancel={cancelAllDrags}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${musicConfig.name} (${formatMs(mStart)}–${formatMs(mEnd)}) — Click to select, drag to shift, edges to trim`}
                      className={`theme-music-pill keep-white-text absolute top-0.5 bottom-0.5 rounded-[5px] border flex items-center cursor-grab active:cursor-grabbing overflow-hidden px-2 transition-colors bg-[#4E346E] hover:bg-[#5B3E80] border-[#8B5CF6]/70 ${
                        selectedMusic ? 'mac-nle-selected z-10' : ''
                      }`}
                    >
                      <div
                        onPointerDown={(e) => handleMusicPillPointerDown(e, musicConfig, 'left')}
                        className="absolute left-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-l-[5px] z-10"
                      />
                      {bars.length > 0 && (
                        <div className="absolute inset-0 flex items-center gap-[2px] px-2 opacity-30 pointer-events-none">
                          {bars.map((v, idx) => (
                            <div
                              key={idx}
                              className="flex-1 bg-[#E9D5FF] rounded-[1px]"
                              style={{ height: `${Math.round(v * 70)}%` }}
                            />
                          ))}
                        </div>
                      )}
                      <span className="keep-white-text relative z-10 flex items-center gap-1 text-[10px] font-medium !text-white pointer-events-none truncate">
                        <Music className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">{musicConfig.name}</span>
                      </span>
                      <div
                        onPointerDown={(e) => handleMusicPillPointerDown(e, musicConfig, 'right')}
                        className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30 rounded-r-[5px] z-10"
                      />
                    </div>
                  )
                })()}
              </div>
            )}

            {/* Active Selection Range Overlay */}
            {selection && selection.endMs > selection.startMs && (
              <div
                className="absolute top-[26px] bottom-0 bg-[var(--accent-soft)] border-x border-[var(--accent-border)] pointer-events-none z-10"
                style={{
                  left: `${(selection.startMs / safeDuration) * 100}%`,
                  width: `${((selection.endMs - selection.startMs) / safeDuration) * 100}%`,
                }}
              />
            )}

            {/* Zero-Rerender Imperative Hover Skimmer & Floating Timecode */}
            <div
              ref={hoverGuideRef}
              style={{ opacity: 0 }}
              className="absolute left-0 top-0 bottom-0 pointer-events-none z-[22] transition-opacity duration-75 will-change-transform"
            >
              <div className="sticky top-1 -translate-x-1/2 w-max z-30 flex justify-center">
                <span
                  ref={hoverTimeRef}
                  className="theme-hover-guide-badge text-[9.5px] font-mono tabular-nums px-1.5 py-px rounded-[4px] leading-tight"
                >
                  00:00.0
                </span>
              </div>
              <div className="theme-hover-guide-line absolute top-[26px] bottom-0 left-0 w-px" />
            </div>

            {/* Signature 5C Floating Dynamic Accent Timecode Playhead (GPU translate3d) */}
            <div
              ref={playheadNeedleRef}
              className="theme-playhead timeline-5c-playhead-line absolute left-0 top-0 bottom-0 -ml-[0.75px] w-[1.5px] pointer-events-none z-[25] will-change-transform"
            >
              <div
                ref={playheadBadgeBoxRef}
                title="Drag to scrub playhead"
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  trySetPointerCapture(e.currentTarget, e.pointerId)
                  playheadDragRef.current = true
                  hideHoverGuideDom()
                  const t = timeFromClientX(e.clientX)
                  applyPlayheadDom(t)
                  onSeek(t)
                }}
                onPointerMove={(e) => {
                  if (!playheadDragRef.current) return
                  e.stopPropagation()
                  const t = timeFromClientX(e.clientX)
                  applyPlayheadDom(t)
                  onSeek(t)
                }}
                onPointerUp={(e) => {
                  tryReleasePointerCapture(e.currentTarget, e.pointerId)
                  if (!playheadDragRef.current) return
                  e.stopPropagation()
                  playheadDragRef.current = false
                }}
                onPointerCancel={cancelAllDrags}
                style={{ transform: 'translate3d(-50%, 0, 0)' }}
                className="sticky top-[2px] pointer-events-auto cursor-ew-resize left-1/2 w-max flex justify-center z-30"
              >
                <div className="timeline-5c-playhead-badge h-[20px] px-1.5 flex items-center justify-center text-[10.5px] font-mono tabular-nums font-semibold leading-none whitespace-nowrap">
                  <span ref={playheadBadgeTimeRef}>{formatCompactClock(safeCurrentTime)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        </div>
        </div>
      </div>

      {/* Native macOS Timeline Right-Click Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onContextMenu={(e) => e.preventDefault()}
          className="mac-menu animate-popover-enter fixed z-50 min-w-[200px]"
        >
          {contextMenu.kind === 'overlay-group' && (
            <>
              <button
                type="button"
                onClick={() => {
                  handleExpandToCluster(contextMenu.cluster)
                  setContextMenu(null)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <ChevronDown className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Expand Group ({contextMenu.cluster.items.length})</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSeek(contextMenu.cluster.startMs)
                  setContextMenu(null)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Jump to Group Start</span>
                </span>
              </button>
            </>
          )}

          {contextMenu.kind === 'overlay' && (() => {
            const item = contextMenu.item
            const ovRef: TimelineOverlayRef = { kind: item.kind, id: item.id }
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSelectOverlay?.(ovRef)
                    setSelectedZoomId(null)
                    setSelectedClipId(null)
                    setSelectedFreezeId(null)
                    setSelectedMusic(false)
                    onSelectCaption?.(null)
                    setContextMenu(null)
                  }}
                  className="mac-menu-item"
                >
                  <span className="flex items-center gap-2">
                    <OverlayMiniIcon subType={item.subType} />
                    <span>Select &amp; Inspect</span>
                  </span>
                </button>
                {onUpdateOverlayTiming && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const minSpan = Math.min(250, safeDuration)
                        const playheadMs = Math.round(livePlayheadMsRef.current)
                        const nextStart = Math.max(0, Math.min(safeDuration - minSpan, playheadMs))
                        const nextEnd =
                          nextStart > item.endMs - minSpan
                            ? Math.min(safeDuration, Math.max(item.endMs, nextStart + 4000))
                            : item.endMs
                        onUpdateOverlayTiming(
                          ovRef,
                          Math.max(0, Math.min(nextStart, nextEnd - minSpan)),
                          nextEnd,
                          true
                        )
                        setContextMenu(null)
                      }}
                      className="mac-menu-item"
                    >
                      <span>Set Start to Playhead</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const minSpan = Math.min(250, safeDuration)
                        const playheadMs = Math.round(livePlayheadMsRef.current)
                        const nextEnd = Math.max(minSpan, Math.min(safeDuration, playheadMs))
                        const nextStart =
                          nextEnd < item.startMs + minSpan
                            ? Math.max(0, nextEnd - 4000)
                            : item.startMs
                        onUpdateOverlayTiming(
                          ovRef,
                          Math.max(0, Math.min(nextStart, nextEnd - minSpan)),
                          nextEnd,
                          true
                        )
                        setContextMenu(null)
                      }}
                      className="mac-menu-item"
                    >
                      <span>Set End to Playhead</span>
                    </button>
                  </>
                )}
                {onDuplicateOverlay && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateOverlay(ovRef)
                      setContextMenu(null)
                    }}
                    className="mac-menu-item"
                  >
                    <span className="flex items-center gap-2">
                      <Copy className="w-3.5 h-3.5 text-[#D4D4D8]" />
                      <span>Duplicate</span>
                    </span>
                  </button>
                )}
                {isOverlaysExpanded && (
                  <button
                    type="button"
                    onClick={() => {
                      setOverlaysExpanded(false)
                      setContextMenu(null)
                    }}
                    className="mac-menu-item"
                  >
                    <span className="flex items-center gap-2">
                      <ChevronUp className="w-3.5 h-3.5 text-[#8B8E98]" />
                      <span>Collapse Overlays</span>
                    </span>
                  </button>
                )}
                {onDeleteOverlay && (
                  <>
                    <div className="my-1 h-px bg-white/[0.08]" />
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteOverlay(ovRef)
                        setContextMenu(null)
                      }}
                      className="mac-menu-item mac-menu-item-danger"
                    >
                      <span className="flex items-center gap-2">
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </span>
                      <kbd className="text-[10px] font-mono opacity-75">Del</kbd>
                    </button>
                  </>
                )}
              </>
            )
          })()}

          {contextMenu.kind === 'zoom' && (() => {
            const seg = contextMenu.seg
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedZoomId(seg.id)
                    setSelectedClipId(null)
                    setSelectedFreezeId(null)
                    setSelectedMusic(false)
                    onSelectOverlay?.(null)
                    onSelectCaption?.(null)
                    setContextMenu(null)
                  }}
                  className="mac-menu-item"
                >
                  <span className="flex items-center gap-2">
                    <ZoomIn className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    <span>Inspect Zoom ({(seg.strength ?? globalZoomStrength).toFixed(1)}x)</span>
                  </span>
                </button>
                {onDuplicateZoomSegment && (
                  <button
                    type="button"
                    onClick={() => {
                      onDuplicateZoomSegment(seg.id)
                      setContextMenu(null)
                    }}
                    className="mac-menu-item"
                  >
                    <span className="flex items-center gap-2">
                      <Copy className="w-3.5 h-3.5 text-[#D4D4D8]" />
                      <span>Duplicate Zoom</span>
                    </span>
                  </button>
                )}
                <div className="my-1 h-px bg-white/[0.08]" />
                <button
                  type="button"
                  onClick={() => {
                    onDeleteZoomSegment(seg.id)
                    if (selectedZoomId === seg.id) setSelectedZoomId(null)
                    setContextMenu(null)
                  }}
                  className="mac-menu-item mac-menu-item-danger"
                >
                  <span className="flex items-center gap-2">
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Zoom</span>
                  </span>
                  <kbd className="text-[10px] font-mono opacity-75">Del</kbd>
                </button>
              </>
            )
          })()}

          {contextMenu.kind === 'clip' && (() => {
            const clip = contextMenu.clip
            const activeClipsCount = track1Clips.filter((c) => !c.isCut).length
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    onSplitAtPlayhead(livePlayheadMsRef.current)
                    setContextMenu(null)
                  }}
                  className="mac-menu-item"
                >
                  <span className="flex items-center gap-2">
                    <Scissors className="w-3.5 h-3.5 text-[#D4D4D8]" />
                    <span>Split at Playhead</span>
                  </span>
                  <kbd className="text-[10px] font-mono opacity-75">S</kbd>
                </button>
                {clip.isCut ? (
                  <button
                    type="button"
                    onClick={() => {
                      onRestoreClip(clip.cutId, clip.cutReason)
                      setSelectedClipId(null)
                      setContextMenu(null)
                    }}
                    className="mac-menu-item !text-[#34D399]"
                  >
                    <span className="flex items-center gap-2">
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Clip</span>
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={activeClipsCount <= 1}
                    onClick={() => {
                      onCutClip(clip.startMs, clip.endMs)
                      setSelectedClipId(null)
                      setContextMenu(null)
                    }}
                    className="mac-menu-item mac-menu-item-danger disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <span className="flex items-center gap-2">
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cut Clip</span>
                    </span>
                  </button>
                )}
              </>
            )
          })()}
        </div>
      )}
    </div>
  )
}

export default memo(TimelineScrubber)
