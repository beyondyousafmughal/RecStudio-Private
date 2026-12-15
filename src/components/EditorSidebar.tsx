import { ChangeEvent, memo, useMemo, useRef, useState } from 'react'
import {
  Image as ImageIcon,
  MousePointer2,
  Video,
  AudioLines,
  Settings,
  Sparkles,
  Upload,
  Trash2,
  Bookmark,
  Check,
  Volume2,
  Scissors,
  Keyboard,
  Play,
  RefreshCw,
  Copy,
  X,
  Layers,
  Smartphone,
  MessageSquareText,
  FileUp,
  Wand2,
  Eye,
  Monitor,
  Music,
  RotateCcw,
  KeyRound,
  FileAudio,
  Download,
  ChevronRight,
  ChevronDown,
  Plus,
} from 'lucide-react'
import { useEffect } from 'react'
import StudioSlider from './StudioSlider'
import {
  CLICK_SOUND_PRESETS,
  playClickSoundPreview,
  playSwooshSound,
} from '../utils/soundFx'
import {
  BACKGROUND_PRESETS,
  BlurRegion,
  CALLOUT_COLOR_PRESETS,
  CLICK_EFFECT_COLOR_PRESETS,
  CalloutKind,
  CanvasCallout,
  CaptionStyle,
  CaptionDirection,
  ClickEffectStyle,
  CursorClickAnimStyle,
  CursorStyle,
  CustomGradientPreset,
  DeviceFrameFinish,
  DeviceFrameKind,
  EditorSettings,
  LiveAnnotation,
  MobileLayoutPreset,
  PerspectiveTiltMode,
  SpotlightRegion,
  SpotlightShape,
  WEBCAM_GLOW_COLOR_PRESETS,
  WebcamCorner,
  WebcamPositionPreset,
  buildCustomGradientId,
  formatCustomGradientCss,
  getWebcamPresetNorm,
  hasSavedBrandPreset,
  isMobileAspectRatio,
  isWebcamCornerPreset,
  loadBrandPresetFromStorage,
  loadCustomGradients,
  normalizeAdvancedEnabled,
  normalizeGradientHex,
  resolveCanvasDimensions,
  resolveEffectiveWebcamAnchor,
  saveBrandPresetToStorage,
  saveCustomGradients,
} from '../utils/autoZoom'
import {
  CaptionSegment,
  formatCaptionsToSrt,
  formatSecTimestampShort,
  formatTranscriptToSrt,
  rebuildWordsFromText,
  resolveEffectiveDirection,
} from '../utils/captions'
import {
  BUILT_IN_MUSIC_LOOPS,
  BackgroundMusicConfig,
  BuiltInMusicLoopId,
} from '../utils/musicEngine'

type InspectorTab = 'scene' | 'cursor' | 'camera' | 'mobile' | 'captions' | 'audio' | 'settings'
type BackgroundCategory = 'wallpaper' | 'gradient' | 'color'

interface EditorSidebarProps {
  settings: EditorSettings
  onChange: (next: EditorSettings) => void
  clickCount: number
  segmentCount: number
  keystrokeCount: number
  hasWebcam: boolean
  blurRegions: BlurRegion[]
  onUpdateBlur?: (next: BlurRegion) => void
  onRemoveBlur: (id: string) => void
  onClearBlurs: () => void
  spotlightRegions?: SpotlightRegion[]
  onUpdateSpotlight?: (next: SpotlightRegion) => void
  onRemoveSpotlight?: (id: string) => void
  onClearSpotlights?: () => void
  spotlightToolActive?: boolean
  onToggleSpotlightTool?: () => void
  musicConfig?: BackgroundMusicConfig | null
  musicLoading?: boolean
  onSelectBuiltInMusic?: (presetId: BuiltInMusicLoopId) => void
  onImportMusicFile?: () => void
  onUpdateMusicConfig?: (next: BackgroundMusicConfig) => void
  onRemoveMusic?: () => void
  callouts: CanvasCallout[]
  onUpdateCallout: (next: CanvasCallout) => void
  onRemoveCallout: (id: string) => void
  onClearCallouts: () => void
  liveAnnotations?: LiveAnnotation[]
  onUpdateLiveAnnotation?: (next: LiveAnnotation) => void
  onRemoveLiveAnnotation?: (id: string) => void
  selectedOverlay?: { kind: 'blur' | 'spotlight' | 'callout' | 'live' | 'fullcam'; id: string } | null
  onSelectOverlay?: (
    ref: { kind: 'blur' | 'spotlight' | 'callout' | 'live' | 'fullcam'; id: string } | null
  ) => void
  onDuplicateOverlay?: (ref: {
    kind: 'blur' | 'spotlight' | 'callout' | 'live' | 'fullcam'
    id: string
  }) => void
  captions?: CaptionSegment[]
  selectedCaptionId?: string | null
  onSelectCaption?: (id: string | null) => void
  onUpdateCaption?: (next: CaptionSegment, commit?: boolean) => void
  onDeleteCaption?: (id: string) => void
  onClearCaptions?: () => void
  onSeekToMs?: (timeMs: number) => void
  onAutoTranscribe?: (opts?: {
    model?: 'whisper-large-v3-turbo' | 'whisper-large-v3'
    language?: string
  }) => void
  transcribing?: boolean
  transcribeProgress?: { pct: number; stage: string } | null
  transcribeStatus?: string | null
  onImportSrt?: (srtText: string) => void
  onSyncPastedScript?: (scriptText: string) => void
  showMobileSafeZone?: boolean
  onToggleMobileSafeZone?: () => void
  focusTabRequest?: { tab: InspectorTab; nonce: number } | null
  silenceCount?: number
  silenceRemoved?: boolean
  onToggleSilenceRemoval?: () => void
  blurToolActive?: boolean
  onToggleBlurTool?: () => void
  calloutToolKind?: CalloutKind | null
  onSelectCalloutTool?: (kind: CalloutKind | null) => void
  onOpenSettings?: (tab?: 'general' | 'recording' | 'motion' | 'transcription' | 'shortcuts' | 'account') => void
  nativeCursorHidden?: boolean
  onRegenerateSmartZooms?: () => void
  onSelectWebcamPreset?: (preset: WebcamPositionPreset) => void
  fullCamCount?: number
  onAddFullCamAtPlayhead?: () => void
  performanceMode?: 'normal' | 'advanced'
}

// Offline high-craft 1600x900 SVG studio wallpapers encoded cleanly as data URIs (10 swatches for 5-column grid)
const BUILTIN_WALLPAPERS: Array<{ id: string; name: string; dataUrl: string }> = [
  {
    id: 'wp-cobalt-silk',
    name: 'Cobalt Silk Waves',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="csbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#040B1C"/><stop offset="48%" stop-color="#0B245B"/><stop offset="100%" stop-color="#063B59"/></linearGradient><linearGradient id="csw1" x1="0" y1="0" x2="1" y2="0.4"><stop offset="0%" stop-color="#0066FF" stop-opacity="0.65"/><stop offset="55%" stop-color="#0EA5E9" stop-opacity="0.45"/><stop offset="100%" stop-color="#22D3EE" stop-opacity="0.72"/></linearGradient><radialGradient id="csg" cx="76%" cy="24%" r="58%"><stop offset="0%" stop-color="#38BDF8" stop-opacity="0.58"/><stop offset="100%" stop-color="#040B1C" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#csbg)"/><rect width="1600" height="900" fill="url(#csg)"/><path d="M-40 520 C360 340, 740 650, 1180 430 C1380 330, 1520 380, 1640 310 L1640 940 L-40 940 Z" fill="url(#csw1)"/><path d="M-40 690 C420 530, 860 760, 1640 520 L1640 940 L-40 940 Z" fill="#03122E" opacity="0.68"/></svg>`
      ),
  },
  {
    id: 'wp-amber-dunes',
    name: 'Amber Terracotta Dunes',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="adbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#271008"/><stop offset="52%" stop-color="#7C2D12"/><stop offset="100%" stop-color="#B45309"/></linearGradient><radialGradient id="adglow" cx="74%" cy="22%" r="55%"><stop offset="0%" stop-color="#FDE047" stop-opacity="0.52"/><stop offset="55%" stop-color="#F59E0B" stop-opacity="0.28"/><stop offset="100%" stop-color="#7C2D12" stop-opacity="0"/></radialGradient><linearGradient id="add1" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#9A3412"/><stop offset="100%" stop-color="#EA580C"/></linearGradient></defs><rect width="1600" height="900" fill="url(#adbg)"/><rect width="1600" height="900" fill="url(#adglow)"/><path d="M-40 480 Q440 330 920 510 T1640 420 L1640 940 L-40 940 Z" fill="url(#add1)" opacity="0.82"/><path d="M-40 660 Q560 520 1120 670 T1640 610 L1640 940 L-40 940 Z" fill="#431407" opacity="0.88"/></svg>`
      ),
  },
  {
    id: 'wp-emerald-aurora',
    name: 'Emerald Glass Aurora',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="eabg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#03120E"/><stop offset="55%" stop-color="#062925"/><stop offset="100%" stop-color="#041E2B"/></linearGradient><radialGradient id="ea1" cx="28%" cy="32%" r="62%"><stop offset="0%" stop-color="#10B981" stop-opacity="0.62"/><stop offset="100%" stop-color="#03120E" stop-opacity="0"/></radialGradient><radialGradient id="ea2" cx="78%" cy="66%" r="58%"><stop offset="0%" stop-color="#06B6D4" stop-opacity="0.52"/><stop offset="100%" stop-color="#03120E" stop-opacity="0"/></radialGradient><linearGradient id="earib" x1="0" y1="0" x2="1" y2="0.2"><stop offset="0%" stop-color="#34D399" stop-opacity="0.34"/><stop offset="100%" stop-color="#22D3EE" stop-opacity="0.22"/></linearGradient></defs><rect width="1600" height="900" fill="url(#eabg)"/><rect width="1600" height="900" fill="url(#ea1)"/><rect width="1600" height="900" fill="url(#ea2)"/><path d="M-40 420 C380 250, 820 560, 1640 280 L1640 520 C900 720, 420 440, -40 620 Z" fill="url(#earib)"/></svg>`
      ),
  },
  {
    id: 'wp-indigo-mesh',
    name: 'Deep Indigo Mesh',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><radialGradient id="im1" cx="18%" cy="22%" r="68%"><stop offset="0%" stop-color="#4F46E5" stop-opacity="0.82"/><stop offset="100%" stop-color="#090916" stop-opacity="0"/></radialGradient><radialGradient id="im2" cx="84%" cy="76%" r="65%"><stop offset="0%" stop-color="#9333EA" stop-opacity="0.72"/><stop offset="100%" stop-color="#090916" stop-opacity="0"/></radialGradient><radialGradient id="im3" cx="62%" cy="18%" r="50%"><stop offset="0%" stop-color="#3B82F6" stop-opacity="0.52"/><stop offset="100%" stop-color="#090916" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="#090916"/><rect width="1600" height="900" fill="url(#im1)"/><rect width="1600" height="900" fill="url(#im2)"/><rect width="1600" height="900" fill="url(#im3)"/></svg>`
      ),
  },
  {
    id: 'wp-alabaster-mist',
    name: 'Daylight Alabaster Mist',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="ambg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#F7F5F0"/><stop offset="55%" stop-color="#E7E5DF"/><stop offset="100%" stop-color="#D6DCE5"/></linearGradient><radialGradient id="amg" cx="25%" cy="22%" r="58%"><stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.92"/><stop offset="100%" stop-color="#E7E5DF" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#ambg)"/><rect width="1600" height="900" fill="url(#amg)"/><path d="M-40 570 C400 450, 920 670, 1640 480 L1640 940 L-40 940 Z" fill="#CFD6E0" opacity="0.52"/><path d="M-40 720 C520 600, 1080 790, 1640 650 L1640 940 L-40 940 Z" fill="#FFFFFF" opacity="0.55"/></svg>`
      ),
  },
  {
    id: 'wp-obsidian-wave',
    name: 'Obsidian Carbon Wave',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="owbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#07080A"/><stop offset="50%" stop-color="#13161D"/><stop offset="100%" stop-color="#0A0B0F"/></linearGradient><radialGradient id="owg" cx="50%" cy="10%" r="72%"><stop offset="0%" stop-color="#52525B" stop-opacity="0.42"/><stop offset="100%" stop-color="#07080A" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#owbg)"/><rect width="1600" height="900" fill="url(#owg)"/><path d="M-40 500 C360 360, 880 620, 1640 420 L1640 940 L-40 940 Z" fill="#181B24" opacity="0.72"/><path d="M-40 660 C460 560, 980 740, 1640 590 L1640 940 L-40 940 Z" fill="#0B0D12" opacity="0.88"/></svg>`
      ),
  },
  {
    id: 'wp-coral-horizon',
    name: 'Coral Sunset Horizon',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="chbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1B0B1E"/><stop offset="50%" stop-color="#6B1D4A"/><stop offset="100%" stop-color="#C2410C"/></linearGradient><radialGradient id="chg" cx="68%" cy="35%" r="58%"><stop offset="0%" stop-color="#FB7185" stop-opacity="0.72"/><stop offset="55%" stop-color="#F97316" stop-opacity="0.38"/><stop offset="100%" stop-color="#1B0B1E" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#chbg)"/><rect width="1600" height="900" fill="url(#chg)"/><path d="M-40 610 C420 500, 920 690, 1640 530 L1640 940 L-40 940 Z" fill="#17091B" opacity="0.76"/></svg>`
      ),
  },
  {
    id: 'wp-arctic-glacier',
    name: 'Arctic Glacier Blue',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="agbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#082F49"/><stop offset="52%" stop-color="#0284C7"/><stop offset="100%" stop-color="#BAE6FD"/></linearGradient><radialGradient id="agg" cx="75%" cy="22%" r="60%"><stop offset="0%" stop-color="#E0F2FE" stop-opacity="0.76"/><stop offset="100%" stop-color="#0284C7" stop-opacity="0"/></radialGradient></defs><rect width="1600" height="900" fill="url(#agbg)"/><rect width="1600" height="900" fill="url(#agg)"/><polygon points="0,900 540,510 1120,700 1600,410 1600,900" fill="#0C4A6E" opacity="0.45"/><polygon points="280,900 960,560 1600,680 1600,900" fill="#082F49" opacity="0.58"/></svg>`
      ),
  },
  {
    id: 'wp-forest-moss',
    name: 'Forest Moss Mesh',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><radialGradient id="fm1" cx="22%" cy="28%" r="68%"><stop offset="0%" stop-color="#22C55E" stop-opacity="0.46"/><stop offset="100%" stop-color="#07150E" stop-opacity="0"/></radialGradient><radialGradient id="fm2" cx="80%" cy="74%" r="64%"><stop offset="0%" stop-color="#84CC16" stop-opacity="0.34"/><stop offset="100%" stop-color="#07150E" stop-opacity="0"/></radialGradient><linearGradient id="fmb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#05130B"/><stop offset="55%" stop-color="#0E2B1C"/><stop offset="100%" stop-color="#14331A"/></linearGradient></defs><rect width="1600" height="900" fill="url(#fmb)"/><rect width="1600" height="900" fill="url(#fm1)"/><rect width="1600" height="900" fill="url(#fm2)"/></svg>`
      ),
  },
  {
    id: 'wp-twilight-prism',
    name: 'Twilight Prism',
    dataUrl:
      'data:image/svg+xml;utf8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="tpbg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0B0F1E"/><stop offset="50%" stop-color="#1E1B4B"/><stop offset="100%" stop-color="#311038"/></linearGradient><linearGradient id="tpband" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#06B6D4" stop-opacity="0.55"/><stop offset="38%" stop-color="#4F46E5" stop-opacity="0.50"/><stop offset="72%" stop-color="#EC4899" stop-opacity="0.48"/><stop offset="100%" stop-color="#F59E0B" stop-opacity="0.46"/></linearGradient></defs><rect width="1600" height="900" fill="url(#tpbg)"/><polygon points="-200,900 720,0 1240,0 320,900" fill="url(#tpband)" opacity="0.68"/><polygon points="340,900 1160,0 1620,0 820,900" fill="#FFFFFF" opacity="0.06"/></svg>`
      ),
  },
]

const SOLID_COLOR_SWATCHES = [
  { id: '#EF4444', hex: '#EF4444', label: 'Crimson Red' },
  { id: '#F97316', hex: '#F97316', label: 'Sunset Orange' },
  { id: '#F59E0B', hex: '#F59E0B', label: 'Warm Amber' },
  { id: '#EAB308', hex: '#EAB308', label: 'Solar Yellow' },
  { id: '#10B981', hex: '#10B981', label: 'Emerald Green' },
  { id: '#06B6D4', hex: '#06B6D4', label: 'Cyan Teal' },
  { id: '#0066FF', hex: '#0066FF', label: 'Electric Blue' },
  { id: '#4F46E5', hex: '#4F46E5', label: 'Royal Indigo' },
  { id: '#8B5CF6', hex: '#8B5CF6', label: 'Vivid Violet' },
  { id: '#EC4899', hex: '#EC4899', label: 'Magenta Rose' },
  { id: 'solid-obsidian', hex: '#111118', label: 'Charcoal' },
  { id: '#F8FAFC', hex: '#F8FAFC', label: 'Crisp White' },
]

const CURSOR_STYLE_ITEMS: Array<{ id: CursorStyle; label: string }> = [
  { id: 'classic', label: 'Classic Black Arrow' },
  { id: 'hollow-pointer', label: 'Sleek Hollow Pointer' },
  { id: 'white-arrow', label: 'Sharp White Arrow' },
  { id: 'touch-dot', label: 'Soft Touch Dot' },
  { id: 'macos-pointer', label: 'Bold macOS Pointer' },
  { id: 'modern-chevron', label: 'Modern Chevron Arrow' },
  { id: 'pointing-hand', label: 'Pointing Hand' },
  { id: 'minimal-geo', label: 'Minimalist Geometric' },
]

const CLICK_EFFECT_ITEMS: Array<{ id: ClickEffectStyle; label: string }> = [
  { id: 'double-ring', label: 'Double Ring' },
  { id: 'solid-pulse', label: 'Solid Pulse' },
  { id: 'bullseye', label: 'Bullseye' },
  { id: 'starburst', label: 'Starburst' },
]

function CursorStyleGlyphSvg({ style }: { style: CursorStyle }) {
  switch (style) {
    case 'hollow-pointer':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5 3L5 19L9.8 14.5L17.5 13.8Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
    case 'white-arrow':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5 2.5L5 19.5L9.4 15.2L12.6 21.5L15 20.3L11.8 14.1L17.5 13.5Z" fill="#FFFFFF" stroke="#111827" strokeWidth="1.65" strokeLinejoin="round" />
        </svg>
      )
    case 'touch-dot':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="6.5" fill="#FFFFFF" stroke="#111827" strokeWidth="2" />
        </svg>
      )
    case 'macos-pointer':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5 2.5L5 20L9.5 15.6L13.2 22L16.2 20.5L12.5 14.1L18.5 13.7Z" fill="#FFFFFF" stroke="#000000" strokeWidth="2.2" strokeLinejoin="round" />
        </svg>
      )
    case 'modern-chevron':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M4 3L9.5 20.5L12.5 14L19.5 12.2Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )
    case 'pointing-hand':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M10 3.2C10 2.5 10.6 2 11.3 2C12 2 12.6 2.5 12.6 3.2V9.5C13.6 9 14.8 9.4 15.2 10.3C16.1 9.9 17.2 10.3 17.6 11.2C18.4 10.9 19.4 11.5 19.4 12.4V16.8C19.4 19.6 17.2 21.5 14.5 21.5H11.1C9.2 21.5 7.5 20.3 6.6 18.6L4.8 15.1C4.4 14.3 4.8 13.4 5.6 13.1C6.3 12.8 7.1 13.1 7.6 13.8L8.8 15.4V3.2H10Z" fill="#FFFFFF" stroke="#09090B" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      )
    case 'minimal-geo':
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5 3L7.5 19L11.4 13.8L18 11.5Z" fill="#18181B" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
    case 'classic':
    default:
      return (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
          <path d="M5 2.5L5 19.5L9.5 15.2L12.8 21.5L15.4 20.2L12.1 14L17.6 13.5Z" fill="#09090B" stroke="#FFFFFF" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      )
  }
}

function ClickEffectGlyphSvg({ style, color }: { style: ClickEffectStyle; color: string }) {
  switch (style) {
    case 'solid-pulse':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="7.5" fill={color} fillOpacity="0.45" />
          <circle cx="12" cy="12" r="3" fill={color} />
        </svg>
      )
    case 'bullseye':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="9" stroke={color} strokeWidth="1.4" strokeOpacity="0.7" />
          <circle cx="12" cy="12" r="5.5" stroke={color} strokeWidth="1.5" strokeOpacity="0.88" />
          <circle cx="12" cy="12" r="2" fill={color} />
        </svg>
      )
    case 'starburst':
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.7" strokeLinecap="round">
          <line x1="12" y1="3" x2="12" y2="6.5" />
          <line x1="12" y1="17.5" x2="12" y2="21" />
          <line x1="3" y1="12" x2="6.5" y2="12" />
          <line x1="17.5" y1="12" x2="21" y2="12" />
          <line x1="5.6" y1="5.6" x2="8.1" y2="8.1" />
          <line x1="15.9" y1="15.9" x2="18.4" y2="18.4" />
          <line x1="18.4" y1="5.6" x2="15.9" y2="8.1" />
          <line x1="8.1" y1="15.9" x2="5.6" y2="18.4" />
        </svg>
      )
    case 'double-ring':
    default:
      return (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke={color} strokeWidth="1.5" />
          <circle cx="12" cy="12" r="4.8" stroke={color} strokeWidth="1.5" strokeOpacity="0.65" />
        </svg>
      )
  }
}

const CORNERS: Array<{ id: WebcamCorner; label: string }> = [
  { id: 'top-left', label: 'TL' },
  { id: 'top-right', label: 'TR' },
  { id: 'bottom-left', label: 'BL' },
  { id: 'bottom-right', label: 'BR' },
]

const SIDE_PRESETS: Array<{ id: WebcamPositionPreset; label: string }> = [
  { id: 'left', label: 'Left' },
  { id: 'bottom', label: 'Bottom' },
  { id: 'right', label: 'Right' },
]

function SliderControl({
  label,
  valueLabel,
  min,
  max,
  step = 1,
  value,
  onChange,
  centered = false,
  snapPoints,
}: {
  label: string
  valueLabel: string
  min: number
  max: number
  step?: number
  value: number
  onChange: (val: number) => void
  centered?: boolean
  snapPoints?: number[]
}) {
  return (
    <StudioSlider
      label={label}
      valueLabel={valueLabel}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={onChange}
      centered={centered}
      snapPoints={snapPoints}
    />
  )
}

function ToggleRow({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string
  hint?: string
  checked: boolean
  onToggle: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-2 min-h-[26px] py-0.5">
      <div className="min-w-0">
        <div className="text-[12.5px] font-medium text-[#F5F5F7] truncate">{label}</div>
        {hint && <div className="text-[11px] text-[#98989D] leading-tight">{hint}</div>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur()
          onToggle()
        }}
        className="toggle shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
      >
        <span className={`toggle-thumb ${checked ? 'translate-x-4' : 'translate-x-0'}`} />
      </button>
    </div>
  )
}

function InspectorDisclosure({
  title,
  defaultOpen = true,
  rightBadge,
  children,
}: {
  title: string
  defaultOpen?: boolean
  rightBadge?: React.ReactNode
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="border-t border-white/[0.06] pt-3 space-y-2.5">
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.currentTarget.blur()
          setOpen((v) => !v)
        }}
        className="w-full flex items-center justify-between gap-2 text-left group focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] rounded-[4px]"
      >
        <span className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.07em] font-semibold text-[#8B8E98] group-hover:text-[#F4F4F6] transition-colors">
          {open ? (
            <ChevronDown className="w-3 h-3 shrink-0" strokeWidth={2} />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0" strokeWidth={2} />
          )}
          <span>{title}</span>
        </span>
        {rightBadge}
      </button>
      {open && <div className="space-y-2.5">{children}</div>}
    </div>
  )
}

type AdvancedTabKey = 'scene' | 'cursor' | 'camera' | 'mobile' | 'captions' | 'audio'

function AdvancedSection({
  open,
  children,
}: {
  open: boolean
  children: React.ReactNode
}) {
  return (
    <div
      aria-hidden={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-150 ease-studio ${
        open
          ? 'grid-rows-[1fr] opacity-100'
          : 'grid-rows-[0fr] opacity-0 pointer-events-none -mt-3'
      }`}
    >
      <div className={`overflow-hidden min-h-0 -mx-3 px-3 ${open ? 'visible' : 'invisible'}`}>
        <div className="pt-1 space-y-3">
          <div className="h-px bg-white/[0.08]" />
          <div className="text-[11px] font-semibold text-[#98989D]">
            Advanced
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}

function EditorSidebar({
  settings,
  onChange,
  clickCount,
  segmentCount,
  keystrokeCount,
  hasWebcam,
  blurRegions,
  onUpdateBlur,
  onRemoveBlur,
  onClearBlurs,
  spotlightRegions = [],
  onUpdateSpotlight,
  onRemoveSpotlight,
  onClearSpotlights,
  spotlightToolActive: _spotlightToolActive = false,
  onToggleSpotlightTool: _onToggleSpotlightTool,
  musicConfig = null,
  musicLoading = false,
  onSelectBuiltInMusic,
  onImportMusicFile,
  onUpdateMusicConfig,
  onRemoveMusic,
  callouts,
  onUpdateCallout,
  onRemoveCallout,
  onClearCallouts,
  liveAnnotations = [],
  onUpdateLiveAnnotation,
  onRemoveLiveAnnotation,
  selectedOverlay = null,
  onSelectOverlay,
  onDuplicateOverlay,
  captions = [],
  selectedCaptionId = null,
  onSelectCaption,
  onUpdateCaption,
  onDeleteCaption,
  onClearCaptions,
  onSeekToMs,
  onAutoTranscribe,
  transcribing = false,
  transcribeProgress = null,
  transcribeStatus = null,
  onImportSrt,
  onSyncPastedScript,
  showMobileSafeZone = false,
  onToggleMobileSafeZone,
  focusTabRequest = null,
  silenceCount = 0,
  silenceRemoved = false,
  onToggleSilenceRemoval,
  blurToolActive: _blurToolActive = false,
  onToggleBlurTool: _onToggleBlurTool,
  calloutToolKind: _calloutToolKind = null,
  onSelectCalloutTool: _onSelectCalloutTool,
  onOpenSettings,
  nativeCursorHidden = true,
  onRegenerateSmartZooms,
  onSelectWebcamPreset,
  fullCamCount: _fullCamCount = 0,
  onAddFullCamAtPlayhead: _onAddFullCamAtPlayhead,
  performanceMode = 'advanced',
}: EditorSidebarProps) {
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const exportedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const presetToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const transcribeUnsubRef = useRef<(() => void) | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      if (exportedTimerRef.current) clearTimeout(exportedTimerRef.current)
      if (presetToastTimerRef.current) clearTimeout(presetToastTimerRef.current)
      transcribeUnsubRef.current?.()
      transcribeUnsubRef.current = null
    }
  }, [])

  const isNormalMode = performanceMode === 'normal'
  const [activeTab, setActiveTab] = useState<InspectorTab>(() =>
    performanceMode === 'normal' ? 'camera' : 'scene'
  )

  useEffect(() => {
    if (
      isNormalMode &&
      (activeTab === 'scene' || activeTab === 'cursor' || activeTab === 'mobile')
    ) {
      setActiveTab('camera')
    }
  }, [isNormalMode, activeTab])
  const advancedTabs = normalizeAdvancedEnabled(settings.advancedEnabled)
  const toggleAdvancedTab = (tab: AdvancedTabKey) => {
    onChange({
      ...settings,
      advancedEnabled: {
        ...advancedTabs,
        [tab]: !advancedTabs[tab],
      },
    })
  }
  const [pasteScriptOpen, setPasteScriptOpen] = useState(false)
  const [scriptDraft, setScriptDraft] = useState('')
  const srtInputRef = useRef<HTMLInputElement | null>(null)

  // Groq Whisper API config & external pre-made media transcript state
  const [groqApiKey, setGroqApiKey] = useState('')
  const [groqModel, setGroqModel] = useState<'whisper-large-v3-turbo' | 'whisper-large-v3'>(
    'whisper-large-v3-turbo'
  )
  const [groqLanguage, setGroqLanguage] = useState('auto')
  const [externalTranscribing, setExternalTranscribing] = useState(false)
  const [externalProgress, setExternalProgress] = useState<{ pct: number; stage: string } | null>(
    null
  )
  const [externalError, setExternalError] = useState<string | null>(null)
  const [bgUploadError, setBgUploadError] = useState<string | null>(null)
  const [externalTranscript, setExternalTranscript] = useState<{
    fileName: string
    language: string
    text: string
    segments: Array<{ id: string; start: number; end: number; text: string }>
  } | null>(null)
  const [copiedNotice, setCopiedNotice] = useState<'ext' | 'rec' | null>(null)
  const [exportedNotice, setExportedNotice] = useState<string | null>(null)

  useEffect(() => {
    const loadGroq = () => {
      window.electronAPI
        ?.getGroqConfig?.()
        .then((cfg) => {
          if (!cfg) return
          setGroqApiKey((cfg.apiKey || '').trim())
          setGroqModel(cfg.model || 'whisper-large-v3-turbo')
          setGroqLanguage(cfg.language || 'auto')
        })
        .catch(() => {})
    }
    loadGroq()
    window.addEventListener('recstudio:groq-config-updated', loadGroq)
    return () => {
      window.removeEventListener('recstudio:groq-config-updated', loadGroq)
    }
  }, [])

  const groqConfigured = groqApiKey.trim().length > 0

  const handleChangeGroqLanguage = (nextLang: string) => {
    setGroqLanguage(nextLang)
    window.electronAPI?.saveGroqConfig?.({ language: nextLang }).catch(() => {})
  }

  const handleTranscribeExternalMedia = async () => {
    if (externalTranscribing || transcribing || !window.electronAPI?.selectTranscribeMediaFile) return
    setExternalError(null)
    let picked: { filePath: string; fileName: string } | null = null
    try {
      picked = await window.electronAPI.selectTranscribeMediaFile()
    } catch (err) {
      if (mountedRef.current) {
        setExternalError(err instanceof Error ? err.message : 'Could not select media file.')
      }
      return
    }
    if (!picked || !mountedRef.current) return

    setExternalTranscribing(true)
    setExternalProgress({ pct: 6, stage: 'Extracting audio...' })
    transcribeUnsubRef.current?.()
    const offProg = window.electronAPI.onTranscribeProgress?.((p) => {
      if (mountedRef.current) setExternalProgress(p)
    })
    transcribeUnsubRef.current = offProg ?? null
    try {
      const res = await window.electronAPI.runGroqTranscribe({
        filePath: picked.filePath,
        model: groqModel,
        language: groqLanguage,
      })
      if (!mountedRef.current) return
      if (res?.ok && Array.isArray(res.segments)) {
        setExternalTranscript({
          fileName: picked.fileName,
          language: res.language || groqLanguage || 'auto',
          text: res.text || res.segments.map((s) => s.text).join(' ').trim(),
          segments: res.segments,
        })
      } else {
        setExternalError(res?.error || 'Transcription failed.')
      }
    } catch (err) {
      if (mountedRef.current) {
        setExternalError(err instanceof Error ? err.message : 'Transcription failed.')
      }
    } finally {
      offProg?.()
      if (transcribeUnsubRef.current === offProg) {
        transcribeUnsubRef.current = null
      }
      if (mountedRef.current) setExternalTranscribing(false)
    }
  }

  const handleCopyTranscriptText = async (text: string, target: 'ext' | 'rec') => {
    if (!text.trim()) return
    try {
      await navigator.clipboard.writeText(text)
      if (!mountedRef.current) return
      setCopiedNotice(target)
      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current)
      copiedTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopiedNotice((cur) => (cur === target ? null : cur))
      }, 1600)
    } catch {
      // ignore clipboard failures
    }
  }

  const handleExportTranscript = async (
    content: string,
    defaultName: string,
    extension: 'srt' | 'txt'
  ) => {
    if (!content.trim() || !window.electronAPI?.exportTranscriptFile) return
    try {
      const res = await window.electronAPI.exportTranscriptFile({ content, defaultName, extension })
      if (!mountedRef.current) return
      if (res?.ok) {
        setExportedNotice(`Exported .${extension.toUpperCase()}`)
        if (exportedTimerRef.current) clearTimeout(exportedTimerRef.current)
        exportedTimerRef.current = setTimeout(() => {
          if (mountedRef.current) setExportedNotice(null)
        }, 2000)
      }
    } catch (err) {
      if (mountedRef.current) {
        setExternalError(err instanceof Error ? err.message : 'Failed to export transcript.')
      }
    }
  }
  const activeDims = resolveCanvasDimensions(
    settings.aspectRatio,
    undefined,
    settings.customWidth,
    settings.customHeight
  )
  const isMobileMode =
    isMobileAspectRatio(settings.aspectRatio) || activeDims.height > activeDims.width

  const showBg = settings.showBackground !== false

  useEffect(() => {
    if (!focusTabRequest?.tab) return
    if (
      isNormalMode &&
      (focusTabRequest.tab === 'scene' ||
        focusTabRequest.tab === 'cursor' ||
        focusTabRequest.tab === 'mobile')
    ) {
      return
    }
    setActiveTab(focusTabRequest.tab)
  }, [focusTabRequest?.nonce, focusTabRequest?.tab, isNormalMode])
  const [bgCategory, setBgCategory] = useState<BackgroundCategory>(() => {
    if (settings.bgType === 'image' || settings.backgroundId === 'custom') return 'wallpaper'
    if (
      settings.bgType === 'color' ||
      settings.backgroundId.startsWith('#') ||
      settings.backgroundId.startsWith('solid-')
    ) {
      return 'color'
    }
    return 'gradient'
  })

  useEffect(() => {
    if (settings.bgType === 'image' || settings.backgroundId === 'custom') {
      setBgCategory('wallpaper')
    } else if (
      settings.bgType === 'color' ||
      settings.backgroundId.startsWith('#') ||
      settings.backgroundId.startsWith('solid-')
    ) {
      setBgCategory('color')
    } else {
      setBgCategory('gradient')
    }
  }, [settings.bgType, settings.backgroundId])

  const [presetSavedToast, setPresetSavedToast] = useState(false)
  const [savedPresetExists, setSavedPresetExists] = useState(() => hasSavedBrandPreset())
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [customGradients, setCustomGradients] = useState<CustomGradientPreset[]>(() =>
    loadCustomGradients()
  )
  const [gradCreatorOpen, setGradCreatorOpen] = useState(false)
  const [gradColor1, setGradColor1] = useState('#0066FF')
  const [gradColor2, setGradColor2] = useState('#06B6D4')
  const [gradUseColor3, setGradUseColor3] = useState(false)
  const [gradColor3, setGradColor3] = useState('#8B5CF6')
  const [gradHex1, setGradHex1] = useState('#0066FF')
  const [gradHex2, setGradHex2] = useState('#06B6D4')
  const [gradHex3, setGradHex3] = useState('#8B5CF6')
  const [gradAngle, setGradAngle] = useState(135)

  const gradientPresets = useMemo(
    () => BACKGROUND_PRESETS.filter((p) => p.kind === 'gradient'),
    []
  )

  const activeCustomGradStops = useMemo(
    () => (gradUseColor3 ? [gradColor1, gradColor2, gradColor3] : [gradColor1, gradColor2]),
    [gradUseColor3, gradColor1, gradColor2, gradColor3]
  )

  const handleSaveCustomGradient = () => {
    const c1 = normalizeGradientHex(gradHex1, gradColor1)
    const c2 = normalizeGradientHex(gradHex2, gradColor2)
    const c3 = normalizeGradientHex(gradHex3, gradColor3)
    setGradColor1(c1)
    setGradHex1(c1)
    setGradColor2(c2)
    setGradHex2(c2)
    if (gradUseColor3) {
      setGradColor3(c3)
      setGradHex3(c3)
    }
    const stops = gradUseColor3 ? [c1, c2, c3] : [c1, c2]
    const safeAngle = Math.max(0, Math.min(360, Math.round(gradAngle)))
    const id = buildCustomGradientId(safeAngle, stops)
    const entry: CustomGradientPreset = {
      id,
      name: `Custom ${safeAngle}° (${stops.join(' → ')})`,
      angle: safeAngle,
      colors: stops,
      cssPreview: formatCustomGradientCss(safeAngle, stops),
    }
    const nextList = [entry, ...customGradients.filter((g) => g.id !== id)]
    setCustomGradients(nextList)
    saveCustomGradients(nextList)
    onChange({
      ...settings,
      bgType: 'gradient',
      backgroundId: id,
    })
    setGradCreatorOpen(false)
  }

  const handleRemoveCustomGradient = (id: string) => {
    const nextList = customGradients.filter((g) => g.id !== id)
    setCustomGradients(nextList)
    saveCustomGradients(nextList)
    if (settings.bgType !== 'image' && settings.backgroundId === id) {
      onChange({
        ...settings,
        bgType: 'gradient',
        backgroundId: nextList[0]?.id ?? 'aurora-indigo',
      })
    }
  }

  const update = <K extends keyof EditorSettings>(key: K, val: EditorSettings[K]) => {
    onChange({ ...settings, [key]: val })
  }

  const handleSelectPreset = (preset: WebcamPositionPreset) => {
    if (onSelectWebcamPreset) {
      onSelectWebcamPreset(preset)
      return
    }
    const dims = resolveCanvasDimensions(
      settings.aspectRatio,
      null,
      settings.customWidth,
      settings.customHeight
    )
    const effPad = settings.showBackground !== false ? settings.padding : 0
    const margin = Math.max(28, Math.min(effPad * 0.65, 56))
    const { camX, camY } = getWebcamPresetNorm(preset, dims.width, dims.height, settings.webcamSize, margin)
    onChange({
      ...settings,
      camX,
      camY,
      webcamAnchor: preset,
      ...(isWebcamCornerPreset(preset)
        ? {
            webcamCorner: preset,
            ...(isMobileMode ? { mobileBubbleCorner: preset } : {}),
          }
        : {}),
    })
  }

  const activeWebcamAnchor = resolveEffectiveWebcamAnchor(settings)
  const camZoomVal = Math.max(1, Math.min(2.5, settings.camZoom ?? 1))
  const camPanXVal = Math.max(-100, Math.min(100, settings.camPanX ?? 0))
  const camPanYVal = Math.max(-100, Math.min(100, settings.camPanY ?? 0))
  const isFramingModified =
    Math.abs(camZoomVal - 1) > 0.01 || Math.abs(camPanXVal) > 0.5 || Math.abs(camPanYVal) > 0.5

  const handleUploadImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    setBgUploadError(null)
    if (!file) return
    if (file.size > 15 * 1024 * 1024) {
      setBgUploadError('Background image exceeds 15 MB limit.')
      return
    }
    const reader = new FileReader()
    reader.onerror = () => {
      if (mountedRef.current) setBgUploadError('Could not read background image file.')
    }
    reader.onload = () => {
      if (!mountedRef.current || typeof reader.result !== 'string') return
      const dataUrl = reader.result
      const applyBgUrl = (finalUrl: string) => {
        if (!mountedRef.current) return
        onChange({
          ...settingsRef.current,
          bgType: 'image',
          backgroundId: 'custom',
          customImageUrl: finalUrl,
        })
        setBgCategory('wallpaper')
      }
      // Downscale oversized images so localStorage & canvas stay responsive
      const img = new Image()
      img.onload = () => {
        const maxDim = 2560
        if (img.naturalWidth > maxDim || img.naturalHeight > maxDim) {
          const scale = Math.min(maxDim / img.naturalWidth, maxDim / img.naturalHeight)
          const canvas = document.createElement('canvas')
          canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
          canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
          const ctx = canvas.getContext('2d')
          if (ctx) {
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
            const scaled = canvas.toDataURL('image/jpeg', 0.9)
            canvas.width = 0
            canvas.height = 0
            applyBgUrl(scaled)
            return
          }
          canvas.width = 0
          canvas.height = 0
        }
        applyBgUrl(dataUrl)
      }
      img.onerror = () => applyBgUrl(dataUrl)
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  }

  const handleSavePreset = () => {
    if (saveBrandPresetToStorage(settings)) {
      setSavedPresetExists(true)
      setPresetSavedToast(true)
      if (presetToastTimerRef.current) clearTimeout(presetToastTimerRef.current)
      presetToastTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setPresetSavedToast(false)
      }, 1800)
    }
  }

  const handleLoadPreset = () => {
    const loaded = loadBrandPresetFromStorage()
    if (loaded) {
      onChange({ ...settings, ...loaded })
    }
  }

  const railItems: Array<{
    id: InspectorTab
    label: string
    shortLabel: string
    icon: typeof ImageIcon
    badgeDot?: boolean
  }> = [
    ...(!isNormalMode ? [{ id: 'scene' as const, label: 'Canvas & Background', shortLabel: 'Canvas', icon: ImageIcon }] : []),
    ...(!isNormalMode ? [{ id: 'cursor' as const, label: 'Cursor & Motion', shortLabel: 'Cursor', icon: MousePointer2 }] : []),
    { id: 'camera', label: 'Camera & Framing', shortLabel: 'Cam', icon: Video },
    ...(!isNormalMode
      ? [
          {
            id: 'mobile' as const,
            label: 'Mobile Studio',
            shortLabel: 'Mobile',
            icon: Smartphone,
            badgeDot: isMobileMode,
          },
        ]
      : []),
    {
      id: 'captions',
      label: 'Captions & Transcribe',
      shortLabel: 'Captions',
      icon: MessageSquareText,
      badgeDot: captions.length > 0 || Boolean(externalTranscript),
    },
    { id: 'audio', label: 'Audio & Music', shortLabel: 'Audio', icon: AudioLines },
  ]

  const currentSolidHex = settings.backgroundId.startsWith('#')
    ? settings.backgroundId
    : settings.backgroundId === 'solid-chalk'
    ? '#E2E8F0'
    : '#111118'

  const activeRailMeta = railItems.find((r) => r.id === activeTab)
  const activeTabTitle =
    activeTab === 'settings' ? 'Shortcuts' : activeRailMeta?.shortLabel ?? 'Canvas'
  const activeAdvKey: AdvancedTabKey | null =
    activeTab !== 'settings' &&
    !isNormalMode &&
    !(activeTab === 'mobile' && !isMobileMode)
      ? activeTab
      : null
  const activeAdvEnabled = activeAdvKey ? advancedTabs[activeAdvKey] : false

  return (
    <aside className="studio-docked-inspector h-full w-[352px] shrink-0 overflow-hidden flex select-none">
      {/* Left Main Scrollable Inspector Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Pinned Top Inspector Header */}
        <header className="px-4 pt-3 pb-2.5 border-b border-white/[0.06] flex items-end justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-[0.08em] text-[#8E929B] leading-none">
              Inspector
            </div>
            <h2 className="text-[15px] font-semibold text-[#F5F5F7] tracking-tight leading-tight mt-1 truncate">
              {activeTabTitle}
            </h2>
          </div>

          {activeAdvKey && (
            <div className="flex items-center gap-1.5 shrink-0 pb-0.5">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  toggleAdvancedTab(activeAdvKey)
                }}
                className="text-[11px] font-medium text-[#98989D] hover:text-[#F5F5F7] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] rounded-[4px]"
              >
                Advanced
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={activeAdvEnabled}
                aria-label={`Toggle Advanced ${activeTabTitle} controls`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  e.currentTarget.blur()
                  toggleAdvancedTab(activeAdvKey)
                }}
                className="toggle scale-[0.82] origin-right shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
              >
                <span className={`toggle-thumb ${activeAdvEnabled ? 'translate-x-4' : 'translate-x-0'}`} />
              </button>
            </div>
          )}
        </header>

        {/* Scrollable Inspector Property Sheet */}
        <div className="flex-1 min-h-0 overflow-y-auto timeline-slim-scroll px-4 py-3.5 flex flex-col gap-3.5">
          <div key={activeTab} className="flex flex-col gap-3.5 animate-inspector-tab">
        {/* Contextual Selected Overlay / Spotlight / Live Annotation Inspector */}
        {!isNormalMode && selectedOverlay && (() => {
          const selBlur =
            selectedOverlay.kind === 'blur'
              ? blurRegions.find((b) => b.id === selectedOverlay.id) ?? null
              : null
          const selSpotlight =
            selectedOverlay.kind === 'spotlight'
              ? spotlightRegions.find((s) => s.id === selectedOverlay.id) ?? null
              : null
          const selCallout =
            selectedOverlay.kind === 'callout'
              ? callouts.find((c) => c.id === selectedOverlay.id) ?? null
              : null
          const selLive =
            selectedOverlay.kind === 'live'
              ? liveAnnotations.find((a) => a.id === selectedOverlay.id) ?? null
              : null
          if (!selBlur && !selSpotlight && !selCallout && !selLive) return null

          const title = selBlur
            ? 'Privacy Blur'
            : selSpotlight
            ? 'Spotlight Focus'
            : selCallout
            ? selCallout.kind === 'arrow'
              ? 'Arrow Callout'
              : selCallout.kind === 'ring'
              ? 'Highlight Ring'
              : 'Text Badge'
            : selLive
            ? selLive.tool === 'pen'
              ? 'Laser Pen Stroke'
              : selLive.tool === 'highlighter'
              ? 'Highlighter Stroke'
              : selLive.tool === 'circle'
              ? 'Circle / Oval'
              : selLive.tool === 'arrow'
              ? 'Live Arrow'
              : selLive.tool === 'box'
              ? 'Rectangle / Box'
              : `Step Stamp #${selLive.stepNumber ?? 1}`
            : 'Overlay'

          const startMs = selBlur
            ? selBlur.startMs
            : selSpotlight
            ? selSpotlight.startMs
            : selCallout
            ? selCallout.startMs
            : selLive!.startTime
          const endMs = selBlur
            ? selBlur.endMs
            : selSpotlight
            ? selSpotlight.endMs
            : selCallout
            ? selCallout.endMs
            : (selLive!.endTime ?? selLive!.startTime + 3000)

          const colorPalette = [...CALLOUT_COLOR_PRESETS, '#A855F7', '#FFFFFF']

          const deleteSelected = () => {
            if (selBlur) onRemoveBlur(selBlur.id)
            else if (selSpotlight) onRemoveSpotlight?.(selSpotlight.id)
            else if (selCallout) onRemoveCallout(selCallout.id)
            else if (selLive) onRemoveLiveAnnotation?.(selLive.id)
            onSelectOverlay?.(null)
          }

          return (
            <div className="p-2.5 rounded-[10px] bg-[#16181C] border border-white/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Layers className="w-3.5 h-3.5 text-[#D4D4D8] shrink-0" />
                  <span className="text-[12.5px] font-semibold text-[#F4F4F5] truncate">{title}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectOverlay?.(null)}
                  className="text-[#8E929B] hover:text-[#F4F4F5] p-0.5 rounded-[5px]"
                  title="Close overlay inspector"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#8E929B] bg-[#0C0D10] px-2 py-1 rounded-[6px] border border-white/[0.08]">
                <span>{(startMs / 1000).toFixed(1)}s – {(endMs / 1000).toFixed(1)}s</span>
                <span className="text-[#F4F4F5]">{((endMs - startMs) / 1000).toFixed(1)}s</span>
              </div>

              {(selCallout || selLive) && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {colorPalette.map((col) => {
                    const activeCol = selCallout ? selCallout.color : selLive!.color
                    const isSel = activeCol.toLowerCase() === col.toLowerCase()
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => {
                          if (selCallout) onUpdateCallout({ ...selCallout, color: col })
                          else if (selLive) onUpdateLiveAnnotation?.({ ...selLive, color: col })
                        }}
                        className={`w-4 h-4 rounded-full border ${
                          isSel ? 'border-white ring-2 ring-white/70' : 'border-white/20'
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    )
                  })}
                </div>
              )}

              {selBlur && onUpdateBlur && (
                <SliderControl
                  label="Blur Intensity"
                  valueLabel={`${selBlur.intensity || 22}px`}
                  min={6}
                  max={48}
                  step={2}
                  value={selBlur.intensity || 22}
                  onChange={(val) => onUpdateBlur({ ...selBlur, intensity: val })}
                />
              )}

              {selSpotlight && onUpdateSpotlight && (
                <div className="space-y-2.5">
                  <div className="apple-segmented grid grid-cols-2 gap-0.5">
                    {(
                      [
                        { id: 'rounded-box', label: 'Rounded Box' },
                        { id: 'circle-pill', label: 'Circle / Pill' },
                      ] as Array<{ id: SpotlightShape; label: string }>
                    ).map((sOpt) => (
                      <button
                        key={sOpt.id}
                        type="button"
                        onClick={() => onUpdateSpotlight({ ...selSpotlight, shape: sOpt.id })}
                        className={`py-1 px-2 text-[11px] font-medium transition-colors ${
                          selSpotlight.shape === sOpt.id
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {sOpt.label}
                      </button>
                    ))}
                  </div>
                  <SliderControl
                    label="Dim Strength"
                    valueLabel={`${Math.round((selSpotlight.dimOpacity ?? 0.65) * 100)}%`}
                    min={30}
                    max={85}
                    step={5}
                    value={Math.round((selSpotlight.dimOpacity ?? 0.65) * 100)}
                    onChange={(val) =>
                      onUpdateSpotlight({ ...selSpotlight, dimOpacity: val / 100 })
                    }
                  />
                  {selSpotlight.shape === 'rounded-box' && (
                    <SliderControl
                      label="Corner Radius"
                      valueLabel={`${selSpotlight.borderRadius ?? 14}px`}
                      min={0}
                      max={48}
                      step={2}
                      value={selSpotlight.borderRadius ?? 14}
                      onChange={(val) =>
                        onUpdateSpotlight({ ...selSpotlight, borderRadius: val })
                      }
                    />
                  )}
                  <ToggleRow
                    label="Border Glow"
                    checked={selSpotlight.borderGlow !== false}
                    onToggle={() =>
                      onUpdateSpotlight({
                        ...selSpotlight,
                        borderGlow: selSpotlight.borderGlow === false,
                      })
                    }
                  />
                </div>
              )}

              {selCallout && (
                <SliderControl
                  label="Overlay Scale"
                  valueLabel={`${(selCallout.scale ?? 1).toFixed(1)}x`}
                  min={0.5}
                  max={2.4}
                  step={0.1}
                  value={selCallout.scale ?? 1}
                  onChange={(val) => onUpdateCallout({ ...selCallout, scale: val })}
                />
              )}

              {selCallout && selCallout.kind === 'badge' && (
                <input
                  type="text"
                  value={selCallout.text ?? ''}
                  maxLength={32}
                  placeholder="Badge text"
                  onChange={(e) => onUpdateCallout({ ...selCallout, text: e.target.value })}
                  className="mac-input w-full px-2 text-[12px]"
                />
              )}

              {selLive && onUpdateLiveAnnotation && (
                <SliderControl
                  label="Stroke Thickness"
                  valueLabel={`${selLive.strokeWidth}px`}
                  min={2}
                  max={16}
                  step={1}
                  value={selLive.strokeWidth}
                  onChange={(val) => onUpdateLiveAnnotation({ ...selLive, strokeWidth: val })}
                />
              )}

              {selLive && selLive.tool === 'step' && onUpdateLiveAnnotation && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] text-[#EBEBF5]/75">Step Number</span>
                  <input
                    type="number"
                    min={1}
                    max={99}
                    value={selLive.stepNumber ?? 1}
                    onChange={(e) =>
                      onUpdateLiveAnnotation({
                        ...selLive,
                        stepNumber: Math.max(1, parseInt(e.target.value || '1', 10) || 1),
                      })
                    }
                    className="mac-input w-16 px-2 text-[12px] text-center font-mono tabular-nums"
                  />
                </div>
              )}

              <div className="flex items-center gap-1.5 pt-0.5">
                {onDuplicateOverlay && (
                  <button
                    type="button"
                    onClick={() => onDuplicateOverlay(selectedOverlay)}
                    className="btn-studio-secondary flex-1 h-[26px] px-2 text-[11.5px]"
                  >
                    <Copy className="w-3 h-3" />
                    Duplicate
                  </button>
                )}
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="flex-1 h-[26px] px-2 rounded-[6px] bg-[#FF3B4E]/16 hover:bg-[#FF3B4E]/28 text-[11.5px] font-medium text-[#FF3B4E] flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  Delete
                </button>
              </div>
            </div>
          )
        })()}

        {/* ───────── TAB 1: SCENE / CANVAS ───────── */}
        {activeTab === 'scene' && !isNormalMode && (
          <>
            <ToggleRow
              label="Background"
              hint="Wallpaper, padding & frame styling"
              checked={showBg}
              onToggle={() => update('showBackground', !showBg)}
            />

            {showBg && (
              <>
                {/* 3-Way Background Type Selector */}
                <InspectorDisclosure title="Background">
                  <div className="apple-segmented grid grid-cols-3 gap-0.5 !bg-[#13161E] border-white/[0.08]">
                    {(
                      [
                        { id: 'wallpaper', label: 'Image' },
                        { id: 'gradient', label: 'Gradient' },
                        { id: 'color', label: 'Colors' },
                      ] as Array<{ id: BackgroundCategory; label: string }>
                    ).map((cat) => {
                      const active = bgCategory === cat.id
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            setBgCategory(cat.id)
                          }}
                          className={`py-1 text-[11.5px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active
                              ? 'apple-segmented-active'
                              : 'text-[#98989D] hover:text-[#F5F5F7] rounded-[6px]'
                          }`}
                        >
                          {cat.label}
                        </button>
                      )
                    })}
                  </div>

                  {bgCategory === 'wallpaper' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-5 gap-2.5 py-0.5">
                        {BUILTIN_WALLPAPERS.map((wp) => {
                          const active =
                            (settings.bgType === 'image' || settings.backgroundId === 'custom') &&
                            settings.customImageUrl === wp.dataUrl
                          return (
                            <button
                              key={wp.id}
                              type="button"
                              title={wp.name}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                setBgUploadError(null)
                                onChange({
                                  ...settings,
                                  bgType: 'image',
                                  backgroundId: 'custom',
                                  customImageUrl: wp.dataUrl,
                                })
                              }}
                              className={`aspect-square w-full rounded-full overflow-hidden bg-cover bg-center studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                active ? 'is-active' : ''
                              }`}
                              style={{ backgroundImage: `url("${wp.dataUrl}")` }}
                            />
                          )
                        })}
                      </div>

                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleUploadImage}
                      />
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            fileInputRef.current?.click()
                          }}
                          className="btn-studio-secondary flex-1 h-[28px] px-2.5 text-[12px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                        >
                          <Upload className="w-3.5 h-3.5 text-current opacity-80" />
                          Custom Image…
                        </button>
                        {(settings.bgType === 'image' || settings.backgroundId === 'custom') && (
                          <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.currentTarget.blur()
                              setBgUploadError(null)
                              onChange({
                                ...settings,
                                bgType: 'gradient',
                                backgroundId: 'aurora-indigo',
                                customImageUrl: null,
                              })
                            }}
                            title="Reset to gradient preset"
                            className="btn-studio-secondary h-[28px] w-[28px] hover:!text-[#EF4444] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      {bgUploadError && (
                        <div className="px-2.5 py-1.5 rounded-[8px] bg-[#FF3B4E]/10 border border-[#FF3B4E]/35 text-[11px] text-[#FF3B4E]">
                          {bgUploadError}
                        </div>
                      )}
                    </div>
                  )}

                  {bgCategory === 'gradient' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-5 gap-2.5 py-0.5">
                        {gradientPresets.map((preset) => {
                          const active =
                            settings.bgType !== 'image' && settings.backgroundId === preset.id
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.name}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                onChange({
                                  ...settings,
                                  bgType: 'gradient',
                                  backgroundId: preset.id,
                                })
                              }}
                              className={`aspect-square w-full rounded-full relative overflow-hidden studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                active ? 'is-active' : ''
                              }`}
                              style={{ background: preset.cssPreview }}
                            >
                              <span className="sr-only">{preset.name}</span>
                            </button>
                          )
                        })}

                        {customGradients.map((cg) => {
                          const active =
                            settings.bgType !== 'image' && settings.backgroundId === cg.id
                          return (
                            <div key={cg.id} className="relative group/cgrad">
                              <button
                                type="button"
                                title={cg.name}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.currentTarget.blur()
                                  onChange({
                                    ...settings,
                                    bgType: 'gradient',
                                    backgroundId: cg.id,
                                  })
                                }}
                                className={`aspect-square w-full rounded-full relative overflow-hidden studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                  active ? 'is-active' : ''
                                }`}
                                style={{ background: cg.cssPreview }}
                              >
                                <span className="sr-only">{cg.name}</span>
                              </button>
                              <button
                                type="button"
                                title="Remove custom gradient"
                                aria-label={`Remove ${cg.name}`}
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  e.currentTarget.blur()
                                  handleRemoveCustomGradient(cg.id)
                                }}
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#111319] border border-white/25 text-white/85 hover:bg-[#EF4444] hover:border-[#EF4444] hover:text-white flex items-center justify-center opacity-0 group-hover/cgrad:opacity-100 transition-opacity shadow focus:outline-none focus-visible:opacity-100 focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                              >
                                <X className="w-2.5 h-2.5" strokeWidth={2.5} />
                              </button>
                            </div>
                          )
                        })}
                      </div>

                      {!gradCreatorOpen ? (
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            setGradCreatorOpen(true)
                          }}
                          className="btn-studio-secondary w-full h-[28px] px-2.5 text-[12px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                        >
                          <Plus className="w-3.5 h-3.5 text-[var(--accent-text)]" strokeWidth={2} />
                          <span>Create Gradient</span>
                        </button>
                      ) : (
                        <div className="p-2.5 rounded-[11px] bg-[#141720] border border-white/[0.08] space-y-2.5 animate-tab-enter">
                          {/* Live Gradient Preview Bar */}
                          <div
                            className="h-9 w-full rounded-[8px] border border-white/15 relative overflow-hidden flex items-end justify-end p-1.5"
                            style={{
                              background: formatCustomGradientCss(gradAngle, activeCustomGradStops),
                            }}
                          >
                            <span className="thumb-badge keep-white-text px-1.5 py-0.5 rounded-[4px] bg-black/55 border border-white/15 text-[10px] font-mono tabular-nums text-white leading-none">
                              {gradAngle}°
                            </span>
                          </div>

                          {/* Color Stops */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#98989D]">Color 1</span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  maxLength={7}
                                  value={gradHex1}
                                  onChange={(e) => {
                                    const raw = e.target.value
                                    setGradHex1(raw)
                                    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.trim())) {
                                      setGradColor1(normalizeGradientHex(raw.trim(), gradColor1))
                                    }
                                  }}
                                  onBlur={() => {
                                    const norm = normalizeGradientHex(gradHex1, gradColor1)
                                    setGradColor1(norm)
                                    setGradHex1(norm)
                                  }}
                                  aria-label="Gradient Color 1 Hex"
                                  className="mac-input !h-[24px] w-[72px] px-1.5 text-[11px] font-mono uppercase tabular-nums"
                                />
                                <input
                                  type="color"
                                  value={gradColor1}
                                  onChange={(e) => {
                                    const v = e.target.value.toUpperCase()
                                    setGradColor1(v)
                                    setGradHex1(v)
                                  }}
                                  aria-label="Gradient Color 1 Picker"
                                  className="w-6 h-6 rounded-full border-0 bg-transparent cursor-pointer p-0 shrink-0"
                                />
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#98989D]">Color 2</span>
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  maxLength={7}
                                  value={gradHex2}
                                  onChange={(e) => {
                                    const raw = e.target.value
                                    setGradHex2(raw)
                                    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.trim())) {
                                      setGradColor2(normalizeGradientHex(raw.trim(), gradColor2))
                                    }
                                  }}
                                  onBlur={() => {
                                    const norm = normalizeGradientHex(gradHex2, gradColor2)
                                    setGradColor2(norm)
                                    setGradHex2(norm)
                                  }}
                                  aria-label="Gradient Color 2 Hex"
                                  className="mac-input !h-[24px] w-[72px] px-1.5 text-[11px] font-mono uppercase tabular-nums"
                                />
                                <input
                                  type="color"
                                  value={gradColor2}
                                  onChange={(e) => {
                                    const v = e.target.value.toUpperCase()
                                    setGradColor2(v)
                                    setGradHex2(v)
                                  }}
                                  aria-label="Gradient Color 2 Picker"
                                  className="w-6 h-6 rounded-full border-0 bg-transparent cursor-pointer p-0 shrink-0"
                                />
                              </div>
                            </div>

                            {gradUseColor3 ? (
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={(e) => {
                                    e.currentTarget.blur()
                                    setGradUseColor3(false)
                                  }}
                                  title="Remove 3rd color stop"
                                  className="text-[11px] font-medium text-[#98989D] hover:text-[#EF4444] transition-colors flex items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] rounded-[4px]"
                                >
                                  <span>Color 3</span>
                                  <X className="w-3 h-3" />
                                </button>
                                <div className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    maxLength={7}
                                    value={gradHex3}
                                    onChange={(e) => {
                                      const raw = e.target.value
                                      setGradHex3(raw)
                                      if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw.trim())) {
                                        setGradColor3(normalizeGradientHex(raw.trim(), gradColor3))
                                      }
                                    }}
                                    onBlur={() => {
                                      const norm = normalizeGradientHex(gradHex3, gradColor3)
                                      setGradColor3(norm)
                                      setGradHex3(norm)
                                    }}
                                    aria-label="Gradient Color 3 Hex"
                                    className="mac-input !h-[24px] w-[72px] px-1.5 text-[11px] font-mono uppercase tabular-nums"
                                  />
                                  <input
                                    type="color"
                                    value={gradColor3}
                                    onChange={(e) => {
                                      const v = e.target.value.toUpperCase()
                                      setGradColor3(v)
                                      setGradHex3(v)
                                    }}
                                    aria-label="Gradient Color 3 Picker"
                                    className="w-6 h-6 rounded-full border-0 bg-transparent cursor-pointer p-0 shrink-0"
                                  />
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.currentTarget.blur()
                                  setGradUseColor3(true)
                                }}
                                className="text-[11px] font-medium text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] rounded-[4px]"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add 3rd Color Stop</span>
                              </button>
                            )}
                          </div>

                          {/* Angle Presets + Numeric Angle */}
                          <div className="flex items-center justify-between gap-1.5 pt-0.5">
                            <span className="text-[11px] font-medium text-[#98989D] shrink-0">
                              Angle
                            </span>
                            <div className="flex items-center gap-1 flex-wrap justify-end">
                              {[90, 135, 180, 225].map((ang) => {
                                const isAng = gradAngle === ang
                                return (
                                  <button
                                    key={ang}
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={(e) => {
                                      e.currentTarget.blur()
                                      setGradAngle(ang)
                                    }}
                                    className={`h-[22px] px-1.5 rounded-[6px] text-[10.5px] font-mono tabular-nums border transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                      isAng
                                        ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)] font-semibold'
                                        : 'border-white/[0.08] text-[#98989D] hover:text-white hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    {ang}°
                                  </button>
                                )
                              })}
                              <input
                                type="number"
                                min={0}
                                max={360}
                                value={gradAngle}
                                onChange={(e) => {
                                  const v = Number(e.target.value)
                                  if (Number.isFinite(v)) {
                                    setGradAngle(Math.max(0, Math.min(360, Math.round(v))))
                                  }
                                }}
                                aria-label="Custom gradient angle in degrees"
                                className="mac-input !h-[22px] w-[48px] px-1 text-center text-[10.5px] font-mono tabular-nums"
                              />
                            </div>
                          </div>

                          {/* Save / Cancel */}
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                handleSaveCustomGradient()
                              }}
                              className="btn-studio-primary flex-1 h-[28px] text-[12px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                setGradCreatorOpen(false)
                              }}
                              className="btn-studio-secondary h-[28px] px-3 text-[12px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {bgCategory === 'color' && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-6 gap-2 py-0.5">
                        {SOLID_COLOR_SWATCHES.map((sw) => {
                          const active =
                            settings.bgType !== 'image' &&
                            (settings.backgroundId === sw.id || settings.backgroundId === sw.hex)
                          return (
                            <button
                              key={sw.id}
                              type="button"
                              title={sw.label}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                onChange({
                                  ...settings,
                                  bgType: 'color',
                                  backgroundId: sw.id,
                                })
                              }}
                              className={`aspect-square w-full rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                active ? 'is-active' : ''
                              }`}
                              style={{ backgroundColor: sw.hex }}
                            />
                          )
                        })}
                      </div>
                      <label className="flex items-center justify-between px-2.5 h-[30px] rounded-[9px] bg-[#141720] border border-white/[0.08] cursor-pointer">
                        <span className="text-[12px] text-[#EBEBF5]/85">Custom Fill</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-[#98989D] uppercase tabular-nums">
                            {currentSolidHex}
                          </span>
                          <input
                            type="color"
                            value={currentSolidHex}
                            onChange={(e) =>
                              onChange({
                                ...settings,
                                bgType: 'color',
                                backgroundId: e.target.value,
                              })
                            }
                            className="w-5 h-5 rounded-full border-0 bg-transparent cursor-pointer p-0"
                          />
                        </div>
                      </label>
                    </div>
                  )}
                </InspectorDisclosure>

                {/* Core Geometry Disclosure Section */}
                <InspectorDisclosure title="Frame & Geometry">
                  <div className="space-y-3">
                    <SliderControl
                      label="Padding"
                      valueLabel={`${settings.padding}px`}
                      min={0}
                      max={140}
                      step={4}
                      snapPoints={[0, 16, 32, 64, 96, 140]}
                      value={settings.padding}
                      onChange={(val) => update('padding', val)}
                    />
                    <SliderControl
                      label="Radius"
                      valueLabel={`${settings.borderRadius}px`}
                      min={0}
                      max={48}
                      step={2}
                      snapPoints={[0, 8, 16, 20, 32, 48]}
                      value={settings.borderRadius}
                      onChange={(val) => update('borderRadius', val)}
                    />
                  </div>
                </InspectorDisclosure>
              </>
            )}

            {/* Compact Device Frame Picker (Desktop Aspect Ratios) */}
            {!isMobileMode && (() => {
              const rawFrame = settings.deviceFrame as string | undefined
              const normalizedDeviceFrame: DeviceFrameKind =
                rawFrame === 'iphone-pro' || rawFrame === 'iphone'
                  ? 'monitor'
                  : rawFrame === 'win11-window' ||
                    rawFrame === 'browser-frame' ||
                    rawFrame === 'win11' ||
                    rawFrame === 'browser'
                  ? 'none'
                  : ((rawFrame as DeviceFrameKind | undefined) ?? 'none')
              const supportsFinish =
                normalizedDeviceFrame === 'macbook-pro' || normalizedDeviceFrame === 'monitor'
              return (
                <InspectorDisclosure
                  title="Device Frame"
                  rightBadge={
                    normalizedDeviceFrame !== 'none' ? (
                      <span className="text-[10.5px] font-mono text-[#D4D4D8]">
                        {normalizedDeviceFrame === 'macbook-pro'
                          ? 'MacBook Pro'
                          : normalizedDeviceFrame === 'monitor'
                          ? 'Desktop Monitor'
                          : normalizedDeviceFrame === 'studio-glass'
                          ? 'Studio Glass'
                          : 'Cinema Shadow'}
                      </span>
                    ) : undefined
                  }
                >
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        { id: 'none', label: 'None' },
                        { id: 'studio-glass', label: 'Studio Glass' },
                        { id: 'macbook-pro', label: 'MacBook Pro' },
                        { id: 'monitor', label: 'Desktop Monitor' },
                        { id: 'cinema-shadow', label: 'Cinema Shadow' },
                      ] as Array<{ id: DeviceFrameKind; label: string }>
                    ).map((dev) => {
                      const active = normalizedDeviceFrame === dev.id
                      return (
                        <button
                          key={dev.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            update('deviceFrame', dev.id)
                          }}
                          className={`studio-option-card p-2.5 text-left flex flex-col items-center gap-1.5 active:scale-[0.97] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active' : ''
                          }`}
                        >
                          <div className="h-7 w-full flex items-center justify-center">
                            {dev.id === 'none' && (
                              <div className="w-9 h-6 rounded-[4px] border border-dashed border-current opacity-50" />
                            )}
                            {dev.id === 'studio-glass' && (
                              <div className="w-9 h-6 rounded-md border-2 border-current opacity-75 bg-white/[0.10]" />
                            )}
                            {dev.id === 'cinema-shadow' && (
                              <svg className="w-10 h-7 opacity-90" viewBox="0 0 40 28" fill="none">
                                <rect
                                  x="5.5"
                                  y="6"
                                  width="29"
                                  height="18"
                                  rx="3.5"
                                  fill="currentColor"
                                  fillOpacity="0.14"
                                />
                                <rect
                                  x="4.5"
                                  y="3.5"
                                  width="31"
                                  height="19"
                                  rx="3"
                                  fill="currentColor"
                                  fillOpacity="0.10"
                                  stroke="currentColor"
                                  strokeWidth="1.35"
                                />
                              </svg>
                            )}
                            {dev.id === 'macbook-pro' && (
                              <svg className="w-10 h-7 opacity-90" viewBox="0 0 40 28" fill="none">
                                <rect
                                  x="5.5"
                                  y="4"
                                  width="29"
                                  height="17.5"
                                  rx="2.5"
                                  stroke="currentColor"
                                  strokeWidth="1.45"
                                  fill="currentColor"
                                  fillOpacity="0.08"
                                />
                                <rect x="17" y="4.5" width="6" height="1.8" rx="0.8" fill="currentColor" fillOpacity="0.7" />
                                <path
                                  d="M2.5 22.2H37.5L35.8 24.4C35.5 24.8 35 25 34.4 25H5.6C5 25 4.5 24.8 4.2 24.4L2.5 22.2Z"
                                  fill="currentColor"
                                  fillOpacity="0.72"
                                />
                                <rect x="17" y="22.2" width="6" height="1.1" rx="0.55" fill="#090A0C" fillOpacity="0.5" />
                              </svg>
                            )}
                            {dev.id === 'monitor' && (
                              <svg
                                className="w-10 h-7 opacity-90"
                                viewBox="0 0 40 28"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.4"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <rect
                                  x="4"
                                  y="3"
                                  width="32"
                                  height="18"
                                  rx="2.2"
                                  fill="currentColor"
                                  fillOpacity="0.08"
                                />
                                <circle cx="20" cy="4.6" r="0.6" fill="currentColor" stroke="none" />
                                <path d="M18.2 21L17.4 25H22.6L21.8 21" fill="currentColor" fillOpacity="0.2" />
                                <path d="M13 25H27" strokeWidth="1.6" />
                              </svg>
                            )}
                          </div>
                          <span className="text-[11px] font-medium leading-none">{dev.label}</span>
                        </button>
                      )
                    })}
                  </div>
                  {supportsFinish && (
                    <div className="space-y-1.5 pt-2">
                      <div className="text-[11.5px] text-[#98989D]">Device Finish</div>
                      <div className="apple-segmented grid grid-cols-2 gap-0.5 !bg-[#13161E] border-white/[0.08]">
                        {(
                          [
                            { id: 'space-black', label: 'Space Black' },
                            { id: 'silver', label: 'Silver' },
                          ] as Array<{ id: DeviceFrameFinish; label: string }>
                        ).map((fin) => (
                          <button
                            key={fin.id}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.currentTarget.blur()
                              update('deviceFinish', fin.id)
                            }}
                            className={`py-1 text-[11px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                              (settings.deviceFinish ?? 'space-black') === fin.id
                                ? 'apple-segmented-active'
                                : 'text-[#98989D] hover:text-[#F5F5F7] rounded-[6px]'
                            }`}
                          >
                            {fin.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </InspectorDisclosure>
              )
            })()}

            {/* Advanced Scene Section */}
            <AdvancedSection open={advancedTabs.scene}>
              {showBg && (
                <div className="space-y-3">
                  <SliderControl
                    label="Background Blur"
                    valueLabel={`${settings.sceneBlur ?? 0}px`}
                    min={0}
                    max={40}
                    step={2}
                    snapPoints={[0, 8, 16, 24, 32, 40]}
                    value={settings.sceneBlur ?? 0}
                    onChange={(val) => update('sceneBlur', val)}
                  />
                  <ToggleRow
                    label="Drop Shadow"
                    checked={settings.shadowEnabled}
                    onToggle={() => update('shadowEnabled', !settings.shadowEnabled)}
                  />
                  {settings.shadowEnabled && (
                    <SliderControl
                      label="Shadow Depth"
                      valueLabel={`${settings.shadowIntensity}%`}
                      min={0}
                      max={100}
                      step={5}
                      snapPoints={[0, 25, 50, 75, 100]}
                      value={settings.shadowIntensity}
                      onChange={(val) => update('shadowIntensity', val)}
                    />
                  )}
                </div>
              )}

              {/* 3D Perspective Tilt Controls */}
              <div className="space-y-2">
                <span className="text-[11.5px] text-[#98989D]">3D Perspective Tilt</span>
                <div className="apple-segmented grid grid-cols-4 gap-0.5 !bg-[#13161E] border-white/[0.08]">
                  {(
                    [
                      { id: 'flat', label: 'Flat' },
                      { id: 'left-hero', label: 'Left' },
                      { id: 'right-hero', label: 'Right' },
                      { id: 'dynamic', label: 'Dynamic' },
                    ] as Array<{ id: PerspectiveTiltMode; label: string }>
                  ).map((tm) => (
                    <button
                      key={tm.id}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.currentTarget.blur()
                        update('perspectiveTiltMode', tm.id)
                      }}
                      className={`py-1 px-0.5 text-[10.5px] font-medium truncate transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                        (settings.perspectiveTiltMode ?? 'flat') === tm.id
                          ? 'apple-segmented-active'
                          : 'text-[#98989D] hover:text-[#F5F5F7] rounded-[6px]'
                      }`}
                    >
                      {tm.label}
                    </button>
                  ))}
                </div>
                {(settings.perspectiveTiltMode ?? 'flat') !== 'flat' && (
                  <SliderControl
                    label="Tilt Depth"
                    valueLabel={`${settings.perspectiveTiltDepth ?? 55}%`}
                    min={0}
                    max={100}
                    step={5}
                    snapPoints={[0, 25, 50, 75, 100]}
                    value={settings.perspectiveTiltDepth ?? 55}
                    onChange={(val) => update('perspectiveTiltDepth', val)}
                  />
                )}
                <ToggleRow
                  label="Dynamic Pan Tilt"
                  hint="Subtle camera pitch during pan"
                  checked={settings.dynamicTiltEnabled}
                  onToggle={() => update('dynamicTiltEnabled', !settings.dynamicTiltEnabled)}
                />
              </div>

              <div className="h-px bg-white/[0.08]" />

              {/* Browser / Window Frame */}
              <div className="space-y-2">
                <ToggleRow
                  label="Glass Browser Frame"
                  hint="macOS traffic-light titlebar chrome"
                  checked={settings.windowFrameEnabled}
                  onToggle={() => update('windowFrameEnabled', !settings.windowFrameEnabled)}
                />
                {settings.windowFrameEnabled && (
                  <input
                    type="text"
                    value={settings.windowFrameTitle}
                    maxLength={40}
                    onChange={(e) => update('windowFrameTitle', e.target.value)}
                    placeholder="Window Title"
                    className="mac-input w-full px-2.5 text-[12px]"
                  />
                )}
              </div>

              <div className="h-px bg-white/[0.08]" />

              {/* Global Keystrokes HUD Settings */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#98989D]">
                  <Keyboard className="w-3 h-3 text-[#D4D4D8]" />
                  Keystrokes HUD
                </div>
                <ToggleRow
                  label="Keystroke HUD Pill"
                  hint={`${keystrokeCount} key events captured`}
                  checked={settings.keystrokeHudEnabled}
                  onToggle={() => update('keystrokeHudEnabled', !settings.keystrokeHudEnabled)}
                />
              </div>

              <div className="h-px bg-white/[0.08]" />

              {/* Watermark & Brand Presets */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#98989D]">
                  <Sparkles className="w-3 h-3 text-[#D4D4D8]" />
                  Watermark &amp; Brand
                </div>
                <ToggleRow
                  label="Watermark Badge"
                  checked={settings.watermarkEnabled}
                  onToggle={() => update('watermarkEnabled', !settings.watermarkEnabled)}
                />
                {settings.watermarkEnabled && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={settings.watermarkText}
                      maxLength={32}
                      onChange={(e) => update('watermarkText', e.target.value)}
                      placeholder="@YourHandle"
                      className="mac-input w-full px-2.5 text-[12px]"
                    />
                    <div className="grid grid-cols-4 gap-1">
                      {CORNERS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => update('watermarkCorner', c.id)}
                          className={`h-[24px] rounded-[5px] text-[10.5px] font-mono border transition-colors ${
                            settings.watermarkCorner === c.id
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)] font-semibold'
                              : 'bg-[#181A1F] border-white/[0.08] text-[#8B8E98]'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="btn-studio-secondary h-[26px] px-2 text-[11.5px]"
                  >
                    {presetSavedToast ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#34D399]" />
                        Saved
                      </>
                    ) : (
                      <>
                        <Bookmark className="w-3.5 h-3.5 text-[#D4D4D8]" />
                        Save Brand
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={!savedPresetExists}
                    onClick={handleLoadPreset}
                    className="h-[26px] px-2 rounded-[8px] bg-white/[0.10] hover:bg-white/[0.16] disabled:opacity-35 border border-white/20 text-[11.5px] font-medium text-[#F4F4F5] flex items-center justify-center transition-colors"
                  >
                    Apply Saved
                  </button>
                </div>
              </div>

              {/* Active Overlays Lists */}
              {blurRegions.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-[#98989D]">
                    <span>Privacy Blurs ({blurRegions.length})</span>
                    <button
                      type="button"
                      onClick={onClearBlurs}
                      className="text-[#FF3B4E] hover:underline text-[11px]"
                    >
                      Clear all
                    </button>
                  </div>
                  {blurRegions.map((b, idx) => (
                    <div
                      key={b.id}
                      onClick={() => onSelectOverlay?.({ kind: 'blur', id: b.id })}
                      className="flex items-center justify-between px-2.5 h-[26px] rounded-[8px] bg-[#181A1F] border border-white/[0.08] text-[11.5px] cursor-pointer hover:border-white/25"
                    >
                      <span className="text-[#EBEBF5]/85">Blur #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveBlur(b.id)
                        }}
                        className="text-[#8B8E98] hover:text-[#FF3B4E]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {spotlightRegions.length > 0 && onRemoveSpotlight && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-[#98989D]">
                    <span>Spotlights ({spotlightRegions.length})</span>
                    {onClearSpotlights && (
                      <button
                        type="button"
                        onClick={onClearSpotlights}
                        className="text-[#FF3B4E] hover:underline text-[11px]"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {spotlightRegions.map((sp, idx) => (
                    <div
                      key={sp.id}
                      onClick={() => onSelectOverlay?.({ kind: 'spotlight', id: sp.id })}
                      className="flex items-center justify-between px-2.5 h-[26px] rounded-[8px] bg-[#181A1F] border border-white/[0.08] text-[11.5px] cursor-pointer hover:border-white/25"
                    >
                      <span className="text-[#EBEBF5]/85">Spotlight #{idx + 1}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onRemoveSpotlight(sp.id)
                        }}
                        className="text-[#8B8E98] hover:text-[#FF3B4E]"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {callouts.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-[#98989D]">
                    <span>Callouts ({callouts.length})</span>
                    <button
                      type="button"
                      onClick={onClearCallouts}
                      className="text-[#FF3B4E] hover:underline text-[11px]"
                    >
                      Clear all
                    </button>
                  </div>
                  {callouts.map((c) => (
                    <div
                      key={c.id}
                      onClick={() => onSelectOverlay?.({ kind: 'callout', id: c.id })}
                      className="p-2 rounded-[8px] bg-[#181A1F] border border-white/[0.08] space-y-1.5 cursor-pointer hover:border-white/25"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="capitalize font-medium text-[#F5F5F7] flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: c.color }}
                          />
                          {c.kind}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            onRemoveCallout(c.id)
                          }}
                          className="text-[#8B8E98] hover:text-[#FF3B4E]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      {c.kind === 'badge' && (
                        <input
                          type="text"
                          value={c.text ?? ''}
                          maxLength={28}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => onUpdateCallout({ ...c, text: e.target.value })}
                          placeholder="Badge label"
                          className="mac-input w-full !h-[24px] px-2 text-[11.5px]"
                        />
                      )}
                      <div className="flex items-center gap-1">
                        {CALLOUT_COLOR_PRESETS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onUpdateCallout({ ...c, color: col })
                            }}
                            className={`w-3.5 h-3.5 rounded-full border ${
                              c.color === col ? 'border-white ring-1 ring-white/70' : 'border-white/20'
                            }`}
                            style={{ backgroundColor: col }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </AdvancedSection>
          </>
        )}

        {/* ───────── TAB 2: CURSOR & CLICK EFFECTS STUDIO ───────── */}
        {activeTab === 'cursor' && (
          <>
            {!nativeCursorHidden && (
              <div className="p-2.5 rounded-[10px] bg-[#FF9F0A]/10 border border-[#FF9F0A]/30 text-[11px] text-[#FFD60A]/90 leading-snug">
                OS cursor already baked into this older clip. Leave <strong>Show Cursor</strong> off to prevent double cursors.
              </div>
            )}

            {/* Cursor Visibility + 8 SVG Styles + Size */}
            <InspectorDisclosure title="Cursor Style">
              <ToggleRow
                label="Show Cursor"
                checked={settings.customCursorEnabled}
                onToggle={() => update('customCursorEnabled', !settings.customCursorEnabled)}
              />

              {settings.customCursorEnabled && (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CURSOR_STYLE_ITEMS.map((item) => {
                      const active =
                        (advancedTabs.cursor && settings.cursorAlwaysDefault
                          ? 'classic'
                          : settings.cursorStyle) === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            onChange({
                              ...settings,
                              cursorAlwaysDefault: false,
                              cursorStyle: item.id,
                            })
                          }}
                          className={`studio-option-card h-10 flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active theme-cursor-tile-active' : 'theme-cursor-tile'
                          }`}
                        >
                          <CursorStyleGlyphSvg style={item.id} />
                        </button>
                      )
                    })}
                  </div>

                  <SliderControl
                    label="Cursor Size"
                    valueLabel={`${settings.cursorSize}px`}
                    min={16}
                    max={64}
                    step={2}
                    snapPoints={[16, 24, 32, 48, 64]}
                    value={settings.cursorSize}
                    onChange={(val) => update('cursorSize', val)}
                  />
                </>
              )}
            </InspectorDisclosure>

            {/* Click Effects */}
            <InspectorDisclosure title="Click Effects">
              <ToggleRow
                label="Click Effects"
                hint={`${clickCount} click anchors`}
                checked={settings.ripplesEnabled}
                onToggle={() => update('ripplesEnabled', !settings.ripplesEnabled)}
              />

              {settings.ripplesEnabled && (
                <>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CLICK_EFFECT_ITEMS.map((eff) => {
                      const active = settings.clickEffectStyle === eff.id
                      return (
                        <button
                          key={eff.id}
                          type="button"
                          title={eff.label}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            update('clickEffectStyle', eff.id)
                          }}
                          className={`studio-option-card h-10 flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active' : ''
                          }`}
                        >
                          <ClickEffectGlyphSvg style={eff.id} color={settings.rippleColor} />
                        </button>
                      )
                    })}
                  </div>

                  <div className="grid grid-cols-5 gap-2.5 justify-items-center py-0.5">
                    {CLICK_EFFECT_COLOR_PRESETS.map((c) => {
                      const active = settings.rippleColor.toLowerCase() === c.hex.toLowerCase()
                      const isLight = c.hex.toUpperCase() === '#FFFFFF'
                      return (
                        <button
                          key={c.hex}
                          type="button"
                          title={c.name}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            update('rippleColor', c.hex)
                          }}
                          className={`w-7 h-7 rounded-full studio-orb flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active' : ''
                          }`}
                          style={{ backgroundColor: c.hex }}
                        >
                          {active && (
                            <Check
                              className={`w-3.5 h-3.5 ${
                                isLight ? 'text-[#09090B]' : 'keep-white-text text-white'
                              }`}
                              strokeWidth={2.5}
                            />
                          )}
                        </button>
                      )
                    })}
                  </div>

                  <label className="w-full h-[30px] px-2.5 rounded-[9px] bg-[#141720] hover:bg-[#1A1E2A] border border-white/[0.08] flex items-center justify-between cursor-pointer transition-colors">
                    <span className="text-[12px] font-medium text-[#EBEBF5]/85">
                      Custom effect color
                    </span>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-4 h-4 rounded-full border border-white/25"
                        style={{ backgroundColor: settings.rippleColor }}
                      />
                      <input
                        type="color"
                        value={settings.rippleColor}
                        onChange={(e) => update('rippleColor', e.target.value)}
                        className="sr-only"
                      />
                    </div>
                  </label>
                </>
              )}
            </InspectorDisclosure>

            {/* Core Auto-Zoom */}
            <InspectorDisclosure
              title="Auto-Zoom"
              rightBadge={
                <span className="text-[10.5px] font-mono tabular-nums px-1.5 py-px rounded-full bg-white/[0.08] text-[#F4F4F5]">
                  {segmentCount} zooms
                </span>
              }
            >
              <ToggleRow
                label="Auto-Zoom on Clicks"
                checked={settings.autoZoom && settings.autoZoomOnClicks}
                onToggle={() => {
                  const next = !(settings.autoZoom && settings.autoZoomOnClicks)
                  onChange({
                    ...settings,
                    autoZoom: next,
                    autoZoomOnClicks: next,
                  })
                }}
              />
              {settings.autoZoom && settings.autoZoomOnClicks && (
                <SliderControl
                  label="Zoom Strength"
                  valueLabel={`${settings.zoomStrength.toFixed(1)}x`}
                  min={1.4}
                  max={2.8}
                  step={0.1}
                  snapPoints={[1.4, 1.8, 2.1, 2.4, 2.8]}
                  value={settings.zoomStrength}
                  onChange={(val) => update('zoomStrength', val)}
                />
              )}
            </InspectorDisclosure>

            {/* Advanced Cursor, Click Sound & Zoom Controls */}
            <AdvancedSection open={advancedTabs.cursor}>
              <div className="space-y-2.5">
                <ToggleRow
                  label="Loop cursor"
                  hint="Smooth return glide at end"
                  checked={settings.cursorLoop}
                  onToggle={() => update('cursorLoop', !settings.cursorLoop)}
                />
                <ToggleRow
                  label="Always use default cursor"
                  checked={settings.cursorAlwaysDefault}
                  onToggle={() => update('cursorAlwaysDefault', !settings.cursorAlwaysDefault)}
                />
                <ToggleRow
                  label="Hide when idle"
                  checked={settings.cursorAutoHide}
                  onToggle={() => update('cursorAutoHide', !settings.cursorAutoHide)}
                />
                <ToggleRow
                  label="Cursor Motion Blur"
                  checked={settings.cursorMotionBlur}
                  onToggle={() => update('cursorMotionBlur', !settings.cursorMotionBlur)}
                />
              </div>

              <SliderControl
                label="Path Smoothing"
                valueLabel={`${Math.round((settings.cursorSmoothingStrength ?? 0.65) * 100)}%`}
                min={0}
                max={1}
                step={0.05}
                value={settings.cursorSmoothingStrength ?? 0.65}
                onChange={(val) => update('cursorSmoothingStrength', val)}
              />

              <div className="h-px bg-white/[0.06]" />

              {/* Scale on Click + Tactile Physics */}
              <div className="space-y-2.5">
                <ToggleRow
                  label="Scale on click"
                  hint="Physical squish, tilt & spring bounce"
                  checked={settings.cursorScaleOnClick}
                  onToggle={() => update('cursorScaleOnClick', !settings.cursorScaleOnClick)}
                />
                {settings.cursorScaleOnClick && (
                  <>
                    <div className="apple-segmented grid grid-cols-3 gap-0.5">
                      {(
                        [
                          { id: 'spring-press', label: 'Spring Press' },
                          { id: 'tap-tilt', label: 'Tap Tilt' },
                          { id: 'pop-pulse', label: 'Pop Pulse' },
                        ] as Array<{ id: CursorClickAnimStyle; label: string }>
                      ).map((opt) => {
                        const isSel = (settings.cursorClickAnimStyle || 'spring-press') === opt.id
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => update('cursorClickAnimStyle', opt.id)}
                            className={`py-1 px-1.5 text-[10.5px] font-medium transition-colors ${
                              isSel
                                ? 'apple-segmented-active'
                                : 'text-[#98989D] hover:text-[#F5F5F7]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                    <SliderControl
                      label="Scale Strength"
                      valueLabel={`${Math.round(settings.cursorScaleStrength * 100)}%`}
                      min={0.05}
                      max={0.55}
                      step={0.05}
                      value={settings.cursorScaleStrength}
                      onChange={(val) => update('cursorScaleStrength', val)}
                    />
                    <SliderControl
                      label="Bounce Speed"
                      valueLabel={`${settings.cursorBounceSpeed.toFixed(1)}x`}
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={settings.cursorBounceSpeed}
                      onChange={(val) => update('cursorBounceSpeed', val)}
                    />
                  </>
                )}
              </div>

              {settings.ripplesEnabled && (
                <>
                  <div className="h-px bg-white/[0.06]" />
                  <div className="space-y-2.5">
                    <SliderControl
                      label="Effect Size"
                      valueLabel={`${settings.clickEffectSize}px`}
                      min={20}
                      max={100}
                      step={2}
                      value={settings.clickEffectSize}
                      onChange={(val) => update('clickEffectSize', val)}
                    />
                    <SliderControl
                      label="Effect Opacity"
                      valueLabel={`${settings.clickEffectOpacity}%`}
                      min={10}
                      max={100}
                      step={5}
                      value={settings.clickEffectOpacity}
                      onChange={(val) => update('clickEffectOpacity', val)}
                    />
                    <SliderControl
                      label="Effect Duration"
                      valueLabel={`${settings.clickEffectDuration}ms`}
                      min={200}
                      max={1400}
                      step={50}
                      value={settings.clickEffectDuration}
                      onChange={(val) => update('clickEffectDuration', val)}
                    />
                  </div>
                </>
              )}

              <div className="h-px bg-white/[0.06]" />

              {/* 7 Click Sound FX + Swoosh */}
              <div className="space-y-2.5">
                <ToggleRow
                  label="Click Sound"
                  hint="48kHz studio sound effects"
                  checked={settings.clickSoundEnabled}
                  onToggle={() => update('clickSoundEnabled', !settings.clickSoundEnabled)}
                />

                {settings.clickSoundEnabled && (
                  <div className="space-y-2">
                    <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                      {CLICK_SOUND_PRESETS.map((snd) => {
                        const selected = settings.clickSoundId === snd.id
                        return (
                          <div
                            key={snd.id}
                            onClick={() => {
                              update('clickSoundId', snd.id)
                              playClickSoundPreview(snd.id, settings.clickSoundVolume)
                            }}
                            title={snd.hint}
                            className={`w-full px-2.5 h-[28px] rounded-[6px] border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              selected
                                ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-text)]'
                                : 'bg-[#181A1F] border-white/[0.08] text-[#EBEBF5]/80 hover:border-white/25'
                            }`}
                          >
                            <span className="text-[12px] font-medium truncate">{snd.name}</span>
                            <button
                              type="button"
                              title={`Preview ${snd.name}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                playClickSoundPreview(snd.id, settings.clickSoundVolume)
                              }}
                              className="w-5 h-5 rounded-[5px] bg-white/[0.08] hover:bg-white text-white/80 hover:text-[#090A0C] flex items-center justify-center shrink-0 transition-colors"
                            >
                              <Play className="w-2.5 h-2.5 fill-current translate-x-[0.5px]" />
                            </button>
                          </div>
                        )
                      })}
                    </div>

                    <SliderControl
                      label="SFX Volume"
                      valueLabel={`${settings.clickSoundVolume}%`}
                      min={0}
                      max={100}
                      step={5}
                      value={settings.clickSoundVolume}
                      onChange={(val) => update('clickSoundVolume', val)}
                    />
                  </div>
                )}

                <ToggleRow
                  label="Zoom / Page Swoosh"
                  hint="Soft transition whoosh on zoom & scroll"
                  checked={settings.swooshSoundEnabled}
                  onToggle={() => {
                    const next = !settings.swooshSoundEnabled
                    update('swooshSoundEnabled', next)
                    if (next) playSwooshSound(settings.clickSoundVolume)
                  }}
                />
              </div>

              <div className="h-px bg-white/[0.06]" />

              {/* Zoom Duration, Regenerate & Spotlight Halo */}
              <div className="space-y-2.5">
                {settings.autoZoom && settings.autoZoomOnClicks && (
                  <>
                    <SliderControl
                      label="Click Zoom Duration"
                      valueLabel={`${((settings.clickZoomDurationMs ?? 1850) / 1000).toFixed(2)}s`}
                      min={1.0}
                      max={3.5}
                      step={0.05}
                      value={(settings.clickZoomDurationMs ?? 1850) / 1000}
                      onChange={(val) => update('clickZoomDurationMs', Math.round(val * 1000))}
                    />
                    {onRegenerateSmartZooms && (
                      <button
                        type="button"
                        onClick={onRegenerateSmartZooms}
                        className="w-full h-[28px] px-3 rounded-[8px] bg-white/[0.10] hover:bg-white/[0.16] border border-white/20 text-[12px] font-medium text-[#F4F4F5] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Regenerate Click Zooms</span>
                      </button>
                    )}
                  </>
                )}
                <ToggleRow
                  label="Cursor Halo Vignette"
                  checked={settings.spotlightEnabled}
                  onToggle={() => update('spotlightEnabled', !settings.spotlightEnabled)}
                />
              </div>
            </AdvancedSection>
          </>
        )}

        {/* ───────── TAB 3: CAMERA ───────── */}
        {activeTab === 'camera' && (
          <>
            {!hasWebcam && (
              <div className="p-2.5 rounded-[10px] bg-[#141720] border border-white/[0.08] text-[11.5px] text-[#8B8E98] leading-relaxed">
                This clip does not contain a separate camera track. Layout preferences saved here still apply to camera recordings and presets.
              </div>
            )}

            {/* Main Camera Controls */}
            <div className="space-y-3">
              <ToggleRow
                label="Show Camera Bubble"
                checked={settings.webcamEnabled}
                onToggle={() => update('webcamEnabled', !settings.webcamEnabled)}
              />

              <InspectorDisclosure title="Bubble Style &amp; Size">
                <div className="apple-segmented grid grid-cols-2 gap-0.5 !bg-[#13161E] border-white/[0.08]">
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      update('webcamShape', 'circle')
                    }}
                    className={`h-[26px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      settings.webcamShape === 'circle'
                        ? 'apple-segmented-active'
                        : 'text-[#98989D] hover:text-[#F5F5F7] rounded-[6px]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full border-[1.5px] border-current" />
                    <span>Circle</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      update('webcamShape', 'rounded-square')
                    }}
                    className={`h-[26px] flex items-center justify-center gap-1.5 text-[11.5px] font-medium transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      settings.webcamShape === 'rounded-square'
                        ? 'apple-segmented-active'
                        : 'text-[#98989D] hover:text-[#F5F5F7] rounded-[6px]'
                    }`}
                  >
                    <span className="w-3.5 h-3.5 rounded-[4px] border-[1.5px] border-current" />
                    <span>Rounded Sq</span>
                  </button>
                </div>

                <SliderControl
                  label="Bubble Size"
                  valueLabel={`${settings.webcamSize}px`}
                  min={120}
                  max={340}
                  step={4}
                  snapPoints={[120, 180, 230, 280, 340]}
                  value={settings.webcamSize}
                  onChange={(val) => update('webcamSize', val)}
                />
              </InspectorDisclosure>

              <InspectorDisclosure
                title="Position"
                rightBadge={
                  activeWebcamAnchor === 'custom' ? (
                    <span className="text-[10.5px] font-medium px-1.5 py-px rounded-full bg-white/[0.08] text-[#98989D]">
                      Custom
                    </span>
                  ) : undefined
                }
              >
                <div className="grid grid-cols-4 gap-1.5">
                  {CORNERS.map((c) => {
                    const active = activeWebcamAnchor === c.id
                    const dotPos =
                      c.id === 'top-left'
                        ? 'top-1 left-1'
                        : c.id === 'top-right'
                        ? 'top-1 right-1'
                        : c.id === 'bottom-left'
                        ? 'bottom-1 left-1'
                        : 'bottom-1 right-1'
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.currentTarget.blur()
                          handleSelectPreset(c.id)
                        }}
                        title={c.id.replace('-', ' ')}
                        className={`studio-option-card p-1.5 flex flex-col items-center gap-1 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                          active ? 'is-active font-semibold' : ''
                        }`}
                      >
                        <div className="relative w-8 h-5 rounded-[4px] border border-current/25 bg-black/25">
                          <span
                            className={`absolute ${dotPos} w-1.5 h-1.5 rounded-full ${
                              active ? 'bg-[var(--accent)]' : 'bg-current opacity-55'
                            }`}
                          />
                        </div>
                        <span className="text-[10px] font-mono leading-none">{c.label}</span>
                      </button>
                    )
                  })}
                </div>
                {!isNormalMode && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {SIDE_PRESETS.map((p) => {
                      const active = activeWebcamAnchor === p.id
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            handleSelectPreset(p.id)
                          }}
                          className={`studio-option-card h-[28px] text-[11.5px] font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active font-semibold' : ''
                          }`}
                        >
                          {p.label}
                        </button>
                      )
                    })}
                  </div>
                )}
              </InspectorDisclosure>

              {!isNormalMode && (
                <InspectorDisclosure
                  title="Camera Framing"
                  rightBadge={
                    <button
                      type="button"
                      disabled={!isFramingModified}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation()
                        e.currentTarget.blur()
                        onChange({
                          ...settings,
                          camZoom: 1.0,
                          camPanX: 0,
                          camPanY: 0,
                        })
                      }}
                      title="Reset camera framing to 1.0x centered"
                      className={`inline-flex items-center gap-1 text-[11px] font-medium transition-colors focus:outline-none ${
                        isFramingModified
                          ? 'text-[var(--accent-text)] hover:underline cursor-pointer'
                          : 'text-[#98989D]/45 cursor-default'
                      }`}
                    >
                      <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                      Reset
                    </button>
                  }
                >
                  <SliderControl
                    label="Zoom"
                    valueLabel={`${camZoomVal.toFixed(2)}x`}
                    min={1.0}
                    max={2.5}
                    step={0.05}
                    snapPoints={[1.0, 1.35, 1.75, 2.1, 2.5]}
                    value={camZoomVal}
                    onChange={(val) => update('camZoom', val)}
                  />
                  <SliderControl
                    label="Pan X"
                    valueLabel={`${camPanXVal > 0 ? `+${Math.round(camPanXVal)}` : Math.round(camPanXVal)}%`}
                    min={-100}
                    max={100}
                    step={1}
                    snapPoints={[-100, -50, 0, 50, 100]}
                    value={camPanXVal}
                    centered
                    onChange={(val) => update('camPanX', val)}
                  />
                  <SliderControl
                    label="Pan Y"
                    valueLabel={`${camPanYVal > 0 ? `+${Math.round(camPanYVal)}` : Math.round(camPanYVal)}%`}
                    min={-100}
                    max={100}
                    step={1}
                    snapPoints={[-100, -50, 0, 50, 100]}
                    value={camPanYVal}
                    centered
                    onChange={(val) => update('camPanY', val)}
                  />
                </InspectorDisclosure>
              )}
            </div>

            {/* Advanced Camera Controls */}
            {!isNormalMode && (
              <AdvancedSection open={advancedTabs.camera}>
              <div className="space-y-3">
                <ToggleRow
                  label="Smart Dodge"
                  hint="Evades zoomed click targets"
                  checked={settings.smartDodge}
                  onToggle={() => update('smartDodge', !settings.smartDodge)}
                />
                <ToggleRow
                  label="Audio-Reactive Glow"
                  hint="Neon voice aura around camera"
                  checked={settings.webcamAudioGlow}
                  onToggle={() => update('webcamAudioGlow', !settings.webcamAudioGlow)}
                />
                {settings.webcamAudioGlow && (
                  <div className="space-y-2.5 pt-0.5 pl-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] text-[#EBEBF5]/65">Glow Color</span>
                      <div className="flex items-center gap-2">
                        {WEBCAM_GLOW_COLOR_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.currentTarget.blur()
                              update('webcamGlowColor', c)
                            }}
                            className={`w-5 h-5 rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                              settings.webcamGlowColor === c ? 'is-active' : ''
                            }`}
                            style={{
                              backgroundColor: c,
                            }}
                          />
                        ))}
                      </div>
                    </div>
                    <ToggleRow
                      label="Frame Border Pulse"
                      hint="Also pulse video frame edge"
                      checked={settings.frameAudioGlow}
                      onToggle={() => update('frameAudioGlow', !settings.frameAudioGlow)}
                    />
                  </div>
                )}
              </div>
            </AdvancedSection>
            )}
          </>
        )}

        {/* ───────── TAB 4: MOBILE STUDIO & ANIMATED CAPTIONS ───────── */}
        {activeTab === 'mobile' && (
          <>
            {isMobileMode ? (
              <div className="space-y-3.5">
                {/* 6 Visual 1-Click Templates */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#EBEBF5]/45">
                      Templates
                    </span>
                    <span className="text-[10.5px] font-mono px-1.5 py-px rounded-[4px] bg-white/[0.09] border border-white/15 text-[#F4F4F5]">
                      {settings.aspectRatio}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'clean-studio',
                          title: 'Clean Studio',
                          sub: 'Blurred BG + expanding zoom',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-gradient-to-br from-[#312e81]/90 via-[#1e1b4b]/80 to-[#0f172a] border border-white/20 p-1 flex flex-col items-center justify-between relative">
                              <div className="w-full flex justify-end">
                                <div className="w-2 h-2 rounded-full bg-[#30D158]/70 border border-white/40" />
                              </div>
                              <div className="w-full h-[18px] rounded-[3px] bg-[var(--accent-soft)] border border-[var(--accent-border)] shadow-sm" />
                              <div className="h-1 w-4/5 rounded-full bg-[#FACC15]" />
                            </div>
                          ),
                        },
                        {
                          id: 'hook-card',
                          title: 'Hook Card',
                          sub: 'Story text + screen',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-[#070709] border border-white/15 p-1 flex flex-col items-center justify-between">
                              <div className="space-y-0.5 w-full">
                                <div className="h-1 w-5/6 mx-auto rounded-full bg-white/85" />
                                <div className="h-1 w-3/5 mx-auto rounded-full bg-[#EF4444]" />
                              </div>
                              <div className="w-full h-5 rounded-[3px] bg-[var(--accent-soft)] border border-[var(--accent-border)]" />
                              <div className="h-1 w-4/5 rounded-full bg-[#FACC15]" />
                            </div>
                          ),
                        },
                        {
                          id: 'stack',
                          title: 'Stack',
                          sub: 'Cam + ribbon + screen',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-[#070709] border border-white/15 p-0.5 flex flex-col items-center justify-between relative overflow-hidden">
                              <div className="w-full h-4 rounded-[3px] bg-[#30D158]/35 border border-white/25" />
                              <div className="w-full h-1 bg-[#FACC15] flex items-center justify-center">
                                <div className="w-5 h-2 rounded-[2px] bg-white -rotate-2" />
                              </div>
                              <div className="w-full h-4 rounded-[3px] bg-[var(--accent-soft)] border border-[var(--accent-border)]" />
                            </div>
                          ),
                        },
                        {
                          id: 'bubble',
                          title: 'Bubble',
                          sub: 'Full screen + circle cam',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-[var(--accent-soft)] border border-[var(--accent-border)] relative overflow-hidden p-1 flex items-end justify-between">
                              <div className="w-3.5 h-3.5 rounded-full bg-[#30D158]/50 border-[1.5px] border-[#FACC15] mb-1.5" />
                              <div className="w-5 h-1 rounded-full bg-[#FACC15] mb-0.5" />
                            </div>
                          ),
                        },
                        {
                          id: 'cinematic',
                          title: 'Cinematic',
                          sub: 'Blurred movie backdrop',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-gradient-to-b from-[#1e1b4b]/80 via-[#312e81]/60 to-[#09090d] border border-white/15 p-1 flex flex-col items-center justify-center gap-1">
                              <div className="h-0.5 w-3 rounded-full bg-white/50" />
                              <div className="h-1 w-5 rounded-full bg-white/90" />
                              <div className="w-full h-4 rounded-[2px] bg-[var(--accent-soft)] border border-[var(--accent-border)]" />
                              <div className="h-1 w-4 rounded-full bg-white/75" />
                            </div>
                          ),
                        },
                        {
                          id: 'breaking-news',
                          title: 'Breaking News',
                          sub: 'Red badge + news ticker',
                          thumb: (
                            <div className="w-8 h-12 rounded-[5px] bg-[#070709] border border-white/15 p-0.5 flex flex-col justify-between">
                              <div className="space-y-0.5 px-0.5 pt-0.5">
                                <div className="h-1.5 w-3.5 rounded-[2px] bg-[#EF4444]" />
                                <div className="h-1 w-full rounded-full bg-white/90" />
                              </div>
                              <div>
                                <div className="w-full h-4 bg-[var(--accent-soft)] border-t border-[var(--accent-border)]" />
                                <div className="w-full h-1.5 bg-[#18181B] border-t border-[#EF4444]" />
                              </div>
                              <div className="h-1 w-4/5 mx-auto rounded-full bg-[#FACC15] mb-0.5" />
                            </div>
                          ),
                        },
                      ] as Array<{
                        id: MobileLayoutPreset
                        title: string
                        sub: string
                        thumb: JSX.Element
                      }>
                    ).map((tpl) => {
                      const active = settings.mobileLayoutPreset === tpl.id
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            onChange({
                              ...settings,
                              mobileLayoutPreset: tpl.id,
                              mobileScreenFraming:
                                tpl.id === 'bubble' ? 'smart-follow' : settings.mobileScreenFraming,
                              ...(tpl.id === 'hook-card' ? { mobileHookEnabled: true } : {}),
                            })
                          }}
                          className={`studio-option-card p-2 text-left flex items-center gap-2 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active' : ''
                          }`}
                        >
                          <div className="shrink-0">{tpl.thumb}</div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold leading-tight truncate">
                              {tpl.title}
                            </div>
                            <div className="text-[9px] text-[#EBEBF5]/50 leading-tight mt-0.5 line-clamp-2">
                              {tpl.sub}
                            </div>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Essential 2-3 Contextual Template Controls (Main) */}
                <div className="p-3 rounded-[12px] bg-[#141720] border border-white/[0.08] space-y-2.5">
                  {settings.mobileLayoutPreset === 'clean-studio' && (
                    <>
                      <SliderControl
                        label="Wallpaper Blur"
                        valueLabel={`${settings.sceneBlur ?? 18}px`}
                        min={0}
                        max={40}
                        step={2}
                        snapPoints={[0, 8, 16, 24, 32, 40]}
                        value={settings.sceneBlur ?? 18}
                        onChange={(val) => update('sceneBlur', val)}
                      />
                      <ToggleRow
                        label="Auto-Zoom on Clicks"
                        checked={settings.autoZoom && settings.autoZoomOnClicks}
                        onToggle={() => {
                          const next = !(settings.autoZoom && settings.autoZoomOnClicks)
                          onChange({
                            ...settings,
                            autoZoom: next,
                            autoZoomOnClicks: next,
                          })
                        }}
                      />
                      {settings.autoZoom && settings.autoZoomOnClicks && (
                        <SliderControl
                          label="Zoom Strength"
                          valueLabel={`${settings.zoomStrength.toFixed(1)}x`}
                          min={1.4}
                          max={2.8}
                          step={0.1}
                          snapPoints={[1.4, 1.8, 2.1, 2.4, 2.8]}
                          value={settings.zoomStrength}
                          onChange={(val) => update('zoomStrength', val)}
                        />
                      )}
                    </>
                  )}
                  {settings.mobileLayoutPreset === 'hook-card' && (
                    <>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[#EBEBF5]/80 font-medium">Hook Story Text</span>
                          <span className="text-[9.5px] text-[#EBEBF5]/45">Use *word* to highlight</span>
                        </div>
                        <textarea
                          rows={2}
                          value={settings.mobileHookText}
                          maxLength={96}
                          onChange={(e) => update('mobileHookText', e.target.value)}
                          placeholder="Why creators switched to *this workflow*…"
                          className="mac-input w-full !h-auto px-2.5 py-1.5 text-[12px] resize-none"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#EBEBF5]/65">Highlight Color</span>
                        <div className="flex items-center gap-2">
                          {['#EF4444', '#FACC15', '#22D3EE', '#30D158', '#A855F7'].map((col) => (
                            <button
                              key={col}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                update('mobileHookHighlightColor', col)
                              }}
                              className={`w-5 h-5 rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                settings.mobileHookHighlightColor.toUpperCase() === col
                                  ? 'is-active'
                                  : ''
                              }`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={settings.mobileHandleTag}
                        maxLength={32}
                        onChange={(e) => update('mobileHandleTag', e.target.value)}
                        placeholder="@handle"
                        className="mac-input w-full px-2.5 text-[11.5px]"
                      />
                    </>
                  )}
                  {settings.mobileLayoutPreset === 'stack' && (
                    <>
                      {!hasWebcam && (
                        <div className="text-[10.5px] text-[#FFD60A]/85 bg-[#FF9F0A]/10 border border-[#FF9F0A]/25 rounded-[6px] px-2 py-1">
                          No webcam recorded — top cam slot collapses cleanly.
                        </div>
                      )}
                      <div className="space-y-1">
                        <div className="text-[11px] text-[#EBEBF5]/80 font-medium">
                          Center Ribbon Headline
                        </div>
                        <input
                          type="text"
                          value={settings.mobileStackHeadline}
                          maxLength={48}
                          onChange={(e) => update('mobileStackHeadline', e.target.value)}
                          placeholder="WAIT FOR THE RESULT"
                          className="mac-input w-full px-2.5 text-[12px]"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#EBEBF5]/65">Accent Line</span>
                        <div className="flex items-center gap-2">
                          {['#FACC15', '#EF4444', '#22D3EE', '#30D158', '#FFFFFF'].map((col) => (
                            <button
                              key={col}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                update('mobileTemplateAccentColor', col)
                              }}
                              className={`w-5 h-5 rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                settings.mobileTemplateAccentColor.toUpperCase() === col
                                  ? 'is-active'
                                  : ''
                              }`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </div>
                      </div>
                      {hasWebcam && (
                        <SliderControl
                          label="Webcam Zoom / Fit"
                          valueLabel={`${settings.mobileWebcamZoom.toFixed(2)}x`}
                          min={1.0}
                          max={2.2}
                          step={0.05}
                          snapPoints={[1.0, 1.3, 1.6, 1.9, 2.2]}
                          value={settings.mobileWebcamZoom}
                          onChange={(val) => update('mobileWebcamZoom', val)}
                        />
                      )}
                    </>
                  )}
                  {settings.mobileLayoutPreset === 'bubble' && (
                    <>
                      <div className="space-y-1">
                        <div className="text-[11px] text-[#EBEBF5]/80 font-medium">
                          Bubble Position
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {CORNERS.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={(e) => {
                                e.currentTarget.blur()
                                handleSelectPreset(c.id)
                              }}
                              className={`studio-option-card h-[26px] text-[11px] font-mono focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                settings.mobileBubbleCorner === c.id && activeWebcamAnchor !== 'custom'
                                  ? 'is-active font-semibold'
                                  : ''
                              }`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#EBEBF5]/65">Ring Color</span>
                        <div className="flex items-center gap-2">
                          {['#FACC15', '#3B82F6', '#22D3EE', '#30D158', '#EF4444', '#FFFFFF'].map(
                            (col) => (
                              <button
                                key={col}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={(e) => {
                                  e.currentTarget.blur()
                                  update('mobileTemplateAccentColor', col)
                                }}
                                className={`w-5 h-5 rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                                  settings.mobileTemplateAccentColor.toUpperCase() === col
                                    ? 'is-active'
                                    : ''
                                }`}
                                style={{ backgroundColor: col }}
                              />
                            )
                          )}
                        </div>
                      </div>
                      <SliderControl
                        label="Bubble Size"
                        valueLabel={`${settings.webcamSize}px`}
                        min={120}
                        max={320}
                        step={4}
                        snapPoints={[120, 170, 220, 270, 320]}
                        value={settings.webcamSize}
                        onChange={(val) => update('webcamSize', val)}
                      />
                    </>
                  )}
                  {settings.mobileLayoutPreset === 'cinematic' && (
                    <>
                      <input
                        type="text"
                        value={settings.mobileCinematicKicker}
                        maxLength={36}
                        onChange={(e) => update('mobileCinematicKicker', e.target.value)}
                        placeholder="CHAPTER 1 · DEMO"
                        className="mac-input w-full px-2.5 text-[11.5px] uppercase tracking-wider"
                      />
                      <input
                        type="text"
                        value={settings.mobileCinematicTitle}
                        maxLength={48}
                        onChange={(e) => update('mobileCinematicTitle', e.target.value)}
                        placeholder="Main Centered Title"
                        className="mac-input w-full px-2.5 text-[12px]"
                      />
                      <SliderControl
                        label="Ambient Blur"
                        valueLabel={`${settings.mobileCinematicBlur}px`}
                        min={12}
                        max={44}
                        step={2}
                        value={settings.mobileCinematicBlur}
                        onChange={(val) => update('mobileCinematicBlur', val)}
                      />
                    </>
                  )}
                  {settings.mobileLayoutPreset === 'breaking-news' && (
                    <>
                      <div className="grid grid-cols-3 gap-1.5">
                        <input
                          type="text"
                          value={settings.mobileNewsBadgeText}
                          maxLength={16}
                          onChange={(e) => update('mobileNewsBadgeText', e.target.value)}
                          placeholder="BREAKING"
                          className="col-span-1 bg-[#EF4444]/15 border border-[#EF4444]/50 rounded-[6px] px-2 h-[26px] text-[10.5px] font-bold text-white uppercase focus:outline-none"
                        />
                        <input
                          type="text"
                          value={settings.mobileNewsSourceText}
                          maxLength={32}
                          onChange={(e) => update('mobileNewsSourceText', e.target.value)}
                          placeholder="SOURCE: STUDIO"
                          className="mac-input col-span-2 px-2 text-[11px]"
                        />
                      </div>
                      <input
                        type="text"
                        value={settings.mobileNewsHeadline}
                        maxLength={64}
                        onChange={(e) => update('mobileNewsHeadline', e.target.value)}
                        placeholder="MAIN UPPERCASE HEADLINE"
                        className="mac-input w-full px-2.5 text-[12px]"
                      />
                      <input
                        type="text"
                        value={settings.mobileNewsTickerText}
                        maxLength={120}
                        onChange={(e) => update('mobileNewsTickerText', e.target.value)}
                        placeholder="Scrolling news ticker text…"
                        className="mac-input w-full px-2.5 text-[11.5px]"
                      />
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-2.5 rounded-[10px] bg-[#15171B] border border-white/[0.08] text-[11.5px] text-[#8B8E98] leading-relaxed flex items-start gap-2">
                <Eye className="w-3.5 h-3.5 text-[#D4D4D8] shrink-0 mt-0.5" />
                <span>
                  Switch aspect ratio above canvas to <span className="font-mono text-[#F5F5F7]">9:16</span>,{' '}
                  <span className="font-mono text-[#F5F5F7]">4:5</span>, or <span className="font-mono text-[#F5F5F7]">3:4</span> for the 6 Vertical Templates.
                </span>
              </div>
            )}

            <div className="h-px bg-white/[0.08]" />

            {/* Quick jump to Captions & Groq Transcribe */}
            <div className="p-2.5 rounded-[10px] bg-[#15171B] border border-white/[0.08] space-y-2">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#98989D]">
                  <MessageSquareText className="w-3 h-3 text-[#22D3EE]" />
                  Captions{captions.length > 0 ? ` (${captions.length})` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('captions')}
                  className="text-[11px] font-medium text-[#F4F4F5] hover:underline transition-colors"
                >
                  Open Transcribe →
                </button>
              </div>
              <ToggleRow
                label="Show Captions"
                checked={settings.captionsEnabled}
                onToggle={() => update('captionsEnabled', !settings.captionsEnabled)}
              />
            </div>

            {/* Unified Mobile Advanced Controls */}
            <AdvancedSection open={advancedTabs.mobile}>
              {isMobileMode && (
                <div className="space-y-2.5">
                  {settings.mobileLayoutPreset !== 'bubble' && (
                    <div className="apple-segmented grid grid-cols-2 gap-0.5">
                      <button
                        type="button"
                        onClick={() => update('mobileScreenFraming', 'smart-follow')}
                        className={`py-1 text-[11px] font-medium transition-colors ${
                          settings.mobileScreenFraming === 'smart-follow'
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        Smart Follow
                      </button>
                      <button
                        type="button"
                        onClick={() => update('mobileScreenFraming', 'full-fit')}
                        className={`py-1 text-[11px] font-medium transition-colors ${
                          settings.mobileScreenFraming === 'full-fit'
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        Full Screen Fit
                      </button>
                    </div>
                  )}
                  {hasWebcam && settings.mobileLayoutPreset === 'stack' && (
                    <SliderControl
                      label="Top Cam Height"
                      valueLabel={`${settings.mobileTopCamHeightPct}%`}
                      min={22}
                      max={40}
                      step={2}
                      value={settings.mobileTopCamHeightPct}
                      onChange={(val) => update('mobileTopCamHeightPct', val)}
                    />
                  )}
                  {settings.mobileLayoutPreset === 'clean-studio' && hasWebcam && (
                    <ToggleRow
                      label="Webcam Bubble"
                      checked={settings.webcamEnabled}
                      onToggle={() => update('webcamEnabled', !settings.webcamEnabled)}
                    />
                  )}
                  {settings.mobileLayoutPreset === 'clean-studio' &&
                    settings.autoZoom &&
                    settings.autoZoomOnClicks && (
                      <SliderControl
                        label="Click Zoom Duration"
                        valueLabel={`${((settings.clickZoomDurationMs ?? 1850) / 1000).toFixed(2)}s`}
                        min={1.0}
                        max={3.5}
                        step={0.05}
                        value={(settings.clickZoomDurationMs ?? 1850) / 1000}
                        onChange={(val) => update('clickZoomDurationMs', Math.round(val * 1000))}
                      />
                    )}
                  <SliderControl
                    label="Screen Padding"
                    valueLabel={`${settings.padding}px`}
                    min={0}
                    max={80}
                    step={4}
                    value={Math.min(80, settings.padding)}
                    onChange={(val) => update('padding', val)}
                  />
                  <SliderControl
                    label="Zone Gap"
                    valueLabel={`${settings.mobileZoneGap}px`}
                    min={8}
                    max={40}
                    step={2}
                    value={Math.min(40, settings.mobileZoneGap)}
                    onChange={(val) => update('mobileZoneGap', val)}
                  />
                  {onToggleMobileSafeZone && (
                    <ToggleRow
                      label="Social Safe-Zone Guide"
                      hint="Preview TikTok / Reels UI limits"
                      checked={showMobileSafeZone}
                      onToggle={onToggleMobileSafeZone}
                    />
                  )}
                </div>
              )}
            </AdvancedSection>
          </>
        )}

        {/* ───────── TAB 4.5: CAPTIONS & GROQ WHISPER TRANSCRIBE ───────── */}
        {activeTab === 'captions' && (
          <>

            {!groqConfigured ? (
              /* Clean Settings-First Setup Card when API key is not configured */
              <div className="p-3 rounded-[10px] bg-[#15171B] border border-white/[0.08] space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-[6px] bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
                    <KeyRound className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  </div>
                  <div className="text-[12.5px] font-semibold text-[#F5F5F7]">
                    Groq Whisper Setup Required
                  </div>
                </div>
                <p className="text-[11px] text-[#98989D] leading-relaxed">
                  Add your Groq API key in Settings to generate synced captions and transcribe
                  pre-made videos.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenSettings?.('transcription')}
                  className="btn-studio-primary w-full h-[28px] px-3 text-[12px]"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>Open Settings to Add API Key</span>
                </button>
              </div>
            ) : (
              /* Clean Editor Transcribe Panel (once API key is saved in Settings) */
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#98989D]">
                      Language
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenSettings?.('transcription')}
                      className="text-[11px] text-[#D4D4D8] hover:underline flex items-center gap-1 transition-colors"
                      title="Change Groq API Key or Whisper Model in Settings"
                    >
                      <span className="font-mono">
                        {groqModel === 'whisper-large-v3' ? 'Large v3' : 'Turbo'}
                      </span>
                      <span>· Settings</span>
                    </button>
                  </div>
                  <select
                    value={groqLanguage}
                    onChange={(e) => handleChangeGroqLanguage(e.target.value)}
                    className="mac-input w-full px-2.5 text-[12px]"
                  >
                    <option value="auto">Auto-Detect</option>
                    <option value="roman-ur">Roman Urdu</option>
                    <option value="ur">Urdu (اردو)</option>
                    <option value="en">English</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                    <option value="ar">Arabic (العربية)</option>
                    <option value="es">Spanish (Español)</option>
                    <option value="fr">French (Français)</option>
                    <option value="de">German (Deutsch)</option>
                    <option value="pt">Portuguese (Português)</option>
                    <option value="tr">Turkish (Türkçe)</option>
                    <option value="zh">Chinese (中文)</option>
                    <option value="ja">Japanese (日本語)</option>
                  </select>
                </div>

                {onAutoTranscribe && (
                  <button
                    type="button"
                    disabled={transcribing || externalTranscribing}
                    onClick={() =>
                      onAutoTranscribe({ model: groqModel, language: groqLanguage })
                    }
                    className="btn-studio-primary w-full h-[28px] px-3 text-[12px]"
                  >
                    <Wand2 className={`w-3.5 h-3.5 ${transcribing ? 'animate-spin' : ''}`} />
                    <span>
                      {transcribing ? 'Transcribing Recording...' : 'Transcribe Current Recording'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={externalTranscribing || transcribing}
                  onClick={handleTranscribeExternalMedia}
                  className="btn-studio-secondary w-full h-[28px] px-3 text-[12px]"
                >
                  <FileAudio
                    className={`w-3.5 h-3.5 text-[#22D3EE] ${
                      externalTranscribing ? 'animate-pulse' : ''
                    }`}
                  />
                  <span>
                    {externalTranscribing
                      ? 'Transcribing Media...'
                      : 'Transcribe Pre-Made Video...'}
                  </span>
                </button>
              </div>
            )}

            <div className="space-y-2">

              {(transcribing || externalTranscribing) &&
                (transcribeProgress || externalProgress) && (
                  <div className="p-2 rounded-[8px] bg-[#15171B] border border-white/[0.08] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-[#EBEBF5]/80">
                      <span className="truncate">
                        {(externalTranscribing ? externalProgress : transcribeProgress)?.stage}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {(externalTranscribing ? externalProgress : transcribeProgress)?.pct ?? 0}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] transition-all duration-150"
                        style={{
                          width: `${
                            (externalTranscribing ? externalProgress : transcribeProgress)?.pct ?? 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}

              {externalError && !externalTranscribing && (
                <div className="px-2.5 py-1.5 rounded-[8px] bg-[#FF3B4E]/10 border border-[#FF3B4E]/35 text-[11px] text-[#FF8A80]">
                  {externalError}
                </div>
              )}

              {transcribeStatus && !transcribing && (
                <div
                  className={`px-2.5 py-1.5 rounded-[6px] border text-[11px] ${
                    transcribeStatus.startsWith('Error:')
                      ? 'bg-[#FF3B4E]/10 border-[#FF3B4E]/35 text-[#FF8A80]'
                      : 'bg-[#15171B] border-white/[0.08] text-[#8B8E98]'
                  }`}
                >
                  {transcribeStatus}
                </div>
              )}

              {exportedNotice && (
                <div className="px-2.5 py-1 rounded-[6px] bg-[#34D399]/14 border border-[#34D399]/35 text-[11px] text-[#34D399]">
                  {exportedNotice}
                </div>
              )}
            </div>

            {/* External Pre-Made Media Timestamped Transcript Card */}
            {externalTranscript && (
              <div className="p-2.5 rounded-[10px] bg-[#16181C] border border-white/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[12px] font-semibold text-[#F5F5F7] truncate">
                      {externalTranscript.fileName}
                    </div>
                    <div className="text-[10px] text-[#98989D] font-mono">
                      {externalTranscript.segments.length} segments ·{' '}
                      {externalTranscript.language.toUpperCase()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExternalTranscript(null)}
                    className="text-[#98989D] hover:text-[#F5F5F7] p-0.5"
                    title="Close external transcript"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopyTranscriptText(externalTranscript.text, 'ext')}
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Copy className="w-2.5 h-2.5 text-[#22D3EE]" />
                    <span>{copiedNotice === 'ext' ? 'Copied!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportTranscript(
                        formatTranscriptToSrt(externalTranscript.segments),
                        externalTranscript.fileName,
                        'srt'
                      )
                    }
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Download className="w-2.5 h-2.5 text-[#D4D4D8]" />
                    <span>.SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportTranscript(
                        externalTranscript.text,
                        externalTranscript.fileName,
                        'txt'
                      )
                    }
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Download className="w-2.5 h-2.5 text-[#A855F7]" />
                    <span>.TXT</span>
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto timeline-slim-scroll space-y-1 pr-0.5">
                  {externalTranscript.segments.map((seg) => {
                    const effectiveDir = resolveEffectiveDirection(
                      seg.text,
                      settings.captionDirection ?? 'auto'
                    )
                    return (
                      <div
                        key={seg.id}
                        dir={effectiveDir}
                        className={`px-2 py-1.5 rounded-[6px] bg-[#0C0D10] border border-white/[0.06] text-[11px] leading-snug text-[#EBEBF5]/90 ${
                          effectiveDir === 'rtl' ? 'text-right' : 'text-left'
                        }`}
                      >
                        <span
                          dir="ltr"
                          className={`inline-block font-mono text-[10px] text-[#22D3EE] ${
                            effectiveDir === 'rtl' ? 'ml-1.5' : 'mr-1.5'
                          }`}
                        >
                          [{formatSecTimestampShort(seg.start)}–{formatSecTimestampShort(seg.end)}]
                        </span>
                        <span>{seg.text}</span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="h-px bg-white/[0.08]" />

            {/* Core Recording Timeline Captions Controls */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[#98989D]">
                  <MessageSquareText className="w-3 h-3 text-[#22D3EE]" />
                  Recording Captions
                </span>
                {captions.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearCaptions}
                    className="text-[11px] text-[#FF3B4E] hover:underline"
                  >
                    Clear ({captions.length})
                  </button>
                )}
              </div>

              {captions.length > 0 && (
                <div className="grid grid-cols-3 gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyTranscriptText(
                        captions.map((c) => c.text).join(' ').trim(),
                        'rec'
                      )
                    }
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Copy className="w-2.5 h-2.5 text-[#22D3EE]" />
                    <span>{copiedNotice === 'rec' ? 'Copied!' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportTranscript(
                        formatCaptionsToSrt(captions),
                        'recording-captions',
                        'srt'
                      )
                    }
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Download className="w-2.5 h-2.5 text-[#D4D4D8]" />
                    <span>.SRT</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleExportTranscript(
                        captions.map((c) => c.text).join(' ').trim(),
                        'recording-transcript',
                        'txt'
                      )
                    }
                    className="btn-studio-secondary h-[24px] px-1.5 text-[11px]"
                  >
                    <Download className="w-2.5 h-2.5 text-[#A855F7]" />
                    <span>.TXT</span>
                  </button>
                </div>
              )}

              <ToggleRow
                label="Show Captions"
                checked={settings.captionsEnabled}
                onToggle={() => update('captionsEnabled', !settings.captionsEnabled)}
              />

              {/* Compact Text Direction Selector (Auto | LTR | RTL) */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-medium text-[#EBEBF5]/80">Text Direction</span>
                <div className="apple-segmented grid grid-cols-3 gap-0.5">
                  {(
                    [
                      { id: 'auto', label: 'Auto' },
                      { id: 'ltr', label: 'LTR' },
                      { id: 'rtl', label: 'RTL' },
                    ] as Array<{ id: CaptionDirection; label: string }>
                  ).map((opt) => {
                    const active = (settings.captionDirection ?? 'auto') === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => update('captionDirection', opt.id)}
                        className={`px-2 py-0.5 text-[10.5px] font-semibold transition-colors ${
                          active
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {settings.captionsEnabled && (
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'pop-highlight', label: 'Pop Highlight' },
                      { id: 'apple-clean', label: 'Apple Clean' },
                      { id: 'neon-kinetic', label: 'Neon Kinetic' },
                      { id: 'subtitle-classic', label: 'Subtitle Classic' },
                    ] as Array<{ id: CaptionStyle; label: string }>
                  ).map((st) => {
                    const active = settings.captionStyle === st.id
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => {
                          e.currentTarget.blur()
                          update('captionStyle', st.id)
                        }}
                        className={`studio-option-card h-[30px] px-2 text-[11.5px] font-medium focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                          active ? 'is-active font-semibold' : ''
                        }`}
                      >
                        {st.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Advanced Captions Styling & Inline Editor */}
            {!isNormalMode && (
            <AdvancedSection open={advancedTabs.captions}>
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    ref={srtInputRef}
                    type="file"
                    accept=".srt,.vtt,.txt"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (!file || !onImportSrt) return
                      file.text().then((txt) => onImportSrt(txt)).catch(() => {})
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      srtInputRef.current?.click()
                    }}
                    className="btn-studio-secondary h-[28px] px-2 text-[11.5px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                  >
                    <FileUp className="w-3 h-3 text-[#22D3EE]" />
                    <span>Import .srt</span>
                  </button>
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      setPasteScriptOpen((v) => !v)
                    }}
                    className={`studio-option-card h-[28px] px-2 text-[11.5px] font-medium flex items-center justify-center gap-1.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      pasteScriptOpen ? 'is-active' : ''
                    }`}
                  >
                    <MessageSquareText className="w-3 h-3" />
                    <span>Paste Script</span>
                  </button>
                </div>

                {pasteScriptOpen && onSyncPastedScript && (
                  <div className="p-2.5 rounded-[10px] bg-[#141720] border border-white/[0.08] space-y-2">
                    {(() => {
                      const draftDir = resolveEffectiveDirection(
                        scriptDraft,
                        settings.captionDirection ?? 'auto'
                      )
                      return (
                        <textarea
                          rows={3}
                          dir={draftDir}
                          value={scriptDraft}
                          onChange={(e) => setScriptDraft(e.target.value)}
                          placeholder="Paste your voiceover script here to auto-sync with speech peaks…"
                          className={`mac-input w-full !h-auto px-2 py-1.5 text-[11.5px] resize-none ${
                            draftDir === 'rtl' ? 'text-right' : 'text-left'
                          }`}
                        />
                      )
                    })()}
                    <button
                      type="button"
                      disabled={!scriptDraft.trim()}
                      onClick={() => {
                        onSyncPastedScript(scriptDraft)
                        setPasteScriptOpen(false)
                      }}
                      className="btn-studio-primary w-full h-[26px] text-[11.5px]"
                    >
                      Auto-Sync to Speech
                    </button>
                  </div>
                )}

                {settings.captionsEnabled && (
                  <>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[12px] text-[#EBEBF5]/75">Active Color</span>
                      <div className="flex items-center gap-2">
                        {['#FFD60A', '#0A84FF', '#22D3EE', '#30D158', '#FF453A', '#FFFFFF'].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.currentTarget.blur()
                              update('captionHighlightColor', c)
                            }}
                            className={`w-5 h-5 rounded-full studio-orb focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                              settings.captionHighlightColor.toUpperCase() === c ? 'is-active' : ''
                            }`}
                            style={{ backgroundColor: c }}
                          />
                        ))}
                      </div>
                    </div>

                    <SliderControl
                      label="Font Size"
                      valueLabel={`${settings.captionFontSize}px`}
                      min={28}
                      max={76}
                      step={2}
                      snapPoints={[28, 40, 52, 64, 76]}
                      value={settings.captionFontSize}
                      onChange={(val) => update('captionFontSize', val)}
                    />
                    <SliderControl
                      label="Words Per Line"
                      valueLabel={`${settings.captionWordsPerLine}`}
                      min={2}
                      max={6}
                      step={1}
                      snapPoints={[2, 3, 4, 5, 6]}
                      value={settings.captionWordsPerLine}
                      onChange={(val) => update('captionWordsPerLine', val)}
                    />
                    <SliderControl
                      label="Vertical Offset"
                      valueLabel={`${settings.captionVerticalOffset}px`}
                      min={36}
                      max={240}
                      step={6}
                      snapPoints={[36, 90, 144, 192, 240]}
                      value={settings.captionVerticalOffset}
                      onChange={(val) => update('captionVerticalOffset', val)}
                    />

                    <div className="apple-segmented grid grid-cols-2 gap-0.5">
                      <button
                        type="button"
                        onClick={() => update('captionPosition', 'bottom')}
                        className={`py-1 text-[11px] font-medium transition-colors ${
                          settings.captionPosition === 'bottom'
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        Bottom Safe
                      </button>
                      <button
                        type="button"
                        onClick={() => update('captionPosition', 'center-low')}
                        className={`py-1 text-[11px] font-medium transition-colors ${
                          settings.captionPosition === 'center-low'
                            ? 'apple-segmented-active'
                            : 'text-[#98989D] hover:text-[#F5F5F7]'
                        }`}
                      >
                        Center-Low
                      </button>
                    </div>
                  </>
                )}

                {/* Inline Transcript Editor List */}
                {captions.length > 0 && (
                  <div className="space-y-1.5 pt-1 max-h-56 overflow-y-auto timeline-slim-scroll pr-0.5">
                    <div className="text-[11px] font-semibold text-[#98989D]">
                      Transcript ({captions.length})
                    </div>
                    {captions.map((cap) => {
                      const isSel = selectedCaptionId === cap.id
                      const effectiveDir = resolveEffectiveDirection(
                        cap.text,
                        settings.captionDirection ?? 'auto'
                      )
                      return (
                        <div
                          key={cap.id}
                          onClick={() => {
                            onSelectCaption?.(cap.id)
                            onSeekToMs?.(cap.startTime + 60)
                          }}
                          className={`p-2 rounded-[6px] border space-y-1 cursor-pointer transition-colors ${
                            isSel
                              ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                              : 'bg-[#1E1E1E] border-white/[0.08] hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-[#98989D]">
                            <span>
                              {(cap.startTime / 1000).toFixed(1)}s – {(cap.endTime / 1000).toFixed(1)}s
                            </span>
                            {onDeleteCaption && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  onDeleteCaption(cap.id)
                                }}
                                className="text-[#8B8E98] hover:text-[#FF3B4E]"
                                title="Delete caption"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            dir={effectiveDir}
                            value={cap.text}
                            onClick={(e) => e.stopPropagation()}
                            onMouseDown={(e) => e.stopPropagation()}
                            onPointerDown={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const txt = e.target.value
                              onUpdateCaption?.(
                                {
                                  ...cap,
                                  text: txt,
                                  words: rebuildWordsFromText(txt, cap.startTime, cap.endTime),
                                },
                                true
                              )
                            }}
                            className={`mac-input w-full !h-[24px] px-2 text-[11.5px] ${
                              effectiveDir === 'rtl' ? 'text-right' : 'text-left'
                            }`}
                          />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </AdvancedSection>
            )}
          </>
        )}

        {/* ───────── TAB 5: AUDIO & BACKGROUND MUSIC ───────── */}
        {activeTab === 'audio' && (
          <>
            {/* Voice Enhancer (Main) */}
            <InspectorDisclosure title="Voice">
              <ToggleRow
                label="Studio Voice Enhancer"
                hint="HPF 85Hz + clarity + compressor"
                checked={settings.voiceEnhancerEnabled}
                onToggle={() => update('voiceEnhancerEnabled', !settings.voiceEnhancerEnabled)}
              />
            </InspectorDisclosure>

            {/* Background Music Quick Selector & Volume (Main) */}
            <InspectorDisclosure
              title="Background Music"
              rightBadge={
                musicConfig && onRemoveMusic ? (
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation()
                      e.currentTarget.blur()
                      onRemoveMusic()
                    }}
                    className="text-[11px] text-[#FF3B4E] hover:underline focus:outline-none"
                  >
                    Remove
                  </button>
                ) : undefined
              }
            >
              {onImportMusicFile && (
                <button
                  type="button"
                  disabled={musicLoading}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.currentTarget.blur()
                    onImportMusicFile()
                  }}
                  className="btn-studio-secondary w-full h-[30px] px-3 text-[12px] focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)]"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  <span>{musicLoading ? 'Loading Audio…' : 'Import Music (.mp3, .wav)'}</span>
                </button>
              )}

              {onSelectBuiltInMusic && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-[#98989D]">
                    Built-In Studio Loops
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    {BUILT_IN_MUSIC_LOOPS.map((lp) => {
                      const active =
                        musicConfig?.sourceKind === 'preset' && musicConfig?.presetId === lp.id
                      return (
                        <button
                          key={lp.id}
                          type="button"
                          disabled={musicLoading}
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={(e) => {
                            e.currentTarget.blur()
                            onSelectBuiltInMusic(lp.id)
                          }}
                          className={`studio-option-card px-2.5 py-2 text-left flex items-center justify-between focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                            active ? 'is-active' : ''
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-[12px] font-medium truncate">{lp.name}</div>
                            <div className="text-[10.5px] text-[#98989D] truncate">
                              {lp.tagline} · {lp.bpm} BPM
                            </div>
                          </div>
                          {active ? (
                            <Check className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                          ) : (
                            <Play className="w-3 h-3 text-[#98989D] shrink-0" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {musicConfig && onUpdateMusicConfig && (
                <div className="p-3 rounded-[12px] bg-[#141720] border border-white/[0.08] space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px]">
                    <span className="font-medium text-[#F5F5F7] truncate">{musicConfig.name}</span>
                    <span className="font-mono text-[10.5px] text-[var(--accent-text)] shrink-0">Active</span>
                  </div>
                  <SliderControl
                    label="Music Volume"
                    valueLabel={`${musicConfig.volume}%`}
                    min={0}
                    max={100}
                    step={2}
                    snapPoints={[0, 25, 50, 75, 100]}
                    value={musicConfig.volume}
                    onChange={(val) => onUpdateMusicConfig({ ...musicConfig, volume: val })}
                  />
                </div>
              )}
            </InspectorDisclosure>

            {/* Advanced Audio Controls (Ducking, Loop, Fades, Silence Trim) */}
            {!isNormalMode && (
            <AdvancedSection open={advancedTabs.audio}>
              {musicConfig && onUpdateMusicConfig && (
                <div className="space-y-2.5">
                  <ToggleRow
                    label="Auto-Duck on Voice"
                    hint="Smoothly dips music when speaking"
                    checked={musicConfig.autoDuck}
                    onToggle={() =>
                      onUpdateMusicConfig({ ...musicConfig, autoDuck: !musicConfig.autoDuck })
                    }
                  />
                  {musicConfig.autoDuck && (
                    <SliderControl
                      label="Duck Level"
                      valueLabel={`${musicConfig.duckLevel}%`}
                      min={10}
                      max={60}
                      step={2}
                      snapPoints={[10, 24, 36, 48, 60]}
                      value={musicConfig.duckLevel}
                      onChange={(val) => onUpdateMusicConfig({ ...musicConfig, duckLevel: val })}
                    />
                  )}
                  <ToggleRow
                    label="Loop Music"
                    checked={musicConfig.loop}
                    onToggle={() => onUpdateMusicConfig({ ...musicConfig, loop: !musicConfig.loop })}
                  />
                  <SliderControl
                    label="Fade In"
                    valueLabel={`${musicConfig.fadeInSec.toFixed(1)}s`}
                    min={0}
                    max={3}
                    step={0.2}
                    snapPoints={[0, 0.8, 1.5, 2.2, 3.0]}
                    value={musicConfig.fadeInSec}
                    onChange={(val) => onUpdateMusicConfig({ ...musicConfig, fadeInSec: val })}
                  />
                  <SliderControl
                    label="Fade Out"
                    valueLabel={`${musicConfig.fadeOutSec.toFixed(1)}s`}
                    min={0}
                    max={3}
                    step={0.2}
                    snapPoints={[0, 0.8, 1.5, 2.2, 3.0]}
                    value={musicConfig.fadeOutSec}
                    onChange={(val) => onUpdateMusicConfig({ ...musicConfig, fadeOutSec: val })}
                  />
                </div>
              )}

              {musicConfig && onUpdateMusicConfig && onToggleSilenceRemoval && (
                <div className="h-px bg-white/[0.06]" />
              )}

              {onToggleSilenceRemoval && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold text-[#98989D]">
                    Silence Cleanup
                  </div>
                  <button
                    type="button"
                    disabled={silenceCount === 0 && !silenceRemoved}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.currentTarget.blur()
                      onToggleSilenceRemoval()
                    }}
                    className={`w-full h-[30px] px-3 rounded-[9px] border text-[12px] font-medium flex items-center justify-between transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                      silenceRemoved
                        ? 'bg-[#34D399]/14 border-[#34D399]/40 text-[#34D399]'
                        : silenceCount > 0
                        ? 'studio-option-card'
                        : 'btn-studio-secondary opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Scissors className="w-3.5 h-3.5" />
                      {silenceRemoved ? 'Silent Gaps Cut' : 'Auto-Cut Silence (>1.5s)'}
                    </span>
                    <span className="font-mono text-[11px]">{silenceCount}</span>
                  </button>
                </div>
              )}
            </AdvancedSection>
            )}
          </>
        )}

        {/* ───────── TAB 5: EDITOR PREFERENCES & SHORTCUTS ───────── */}
        {activeTab === 'settings' && (
          <>
            <div className="space-y-1.5 text-[12px]">
              {[
                { key: 'Space', label: 'Play / Pause canvas' },
                { key: 'S', label: 'Split clip at playhead' },
                { key: 'Ctrl + Z', label: 'Undo timeline/style change' },
                { key: 'Ctrl + Shift + Z', label: 'Redo change' },
                { key: 'Ctrl + K', label: 'Command Palette' },
                { key: 'Shift + Drag', label: 'Select range on timeline' },
                { key: 'Esc', label: 'Exit blur or callout tool' },
              ].map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between px-2.5 h-[30px] rounded-[9px] bg-[#141720] border border-white/[0.07]"
                >
                  <span className="text-[#EBEBF5]/80">{item.label}</span>
                  <kbd className="kbd-cap">
                    {item.key}
                  </kbd>
                </div>
              ))}
            </div>
            <div className="p-2.5 rounded-[10px] bg-[#141720] border border-white/[0.07] text-[11px] text-[#8B8E98] leading-relaxed">
              Changes to styling, zoom blocks, splits, cuts, blurs, and callouts are auto-saved per project automatically.
            </div>
          </>
        )}
        </div>
        </div>
      </div>

      {/* Right Vertical Circular Icon Rail */}
      <nav
        aria-label="Inspector Sections"
        className="studio-inspector-rail w-[56px] shrink-0 flex flex-col items-center py-4 px-2 gap-3"
      >
        {railItems.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              title={item.label}
              aria-label={item.label}
              aria-pressed={isActive}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.currentTarget.blur()
                setActiveTab(item.id)
              }}
              className={`studio-rail-btn relative w-[40px] h-[40px] rounded-full flex items-center justify-center active:scale-95 focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] ${
                isActive ? 'is-active' : ''
              }`}
            >
              <Icon className="w-[17px] h-[17px]" strokeWidth={isActive ? 2 : 1.7} />
              {item.badgeDot && (
                <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#34D399] ring-2 ring-[var(--bg-app)]" />
              )}
            </button>
          )
        })}
      </nav>
    </aside>
  )
}

export default memo(EditorSidebar)
