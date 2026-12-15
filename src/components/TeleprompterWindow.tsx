import { useEffect, useRef, useState } from 'react'
import { EyeOff, GripHorizontal, Pause, Play, RotateCcw, X } from 'lucide-react'
import StudioSlider from './StudioSlider'

interface TeleprompterPrefs {
  script: string
  speed: number // px/sec
  fontSize: number // px
  opacity: number // 0.35..0.98
}

const STORAGE_KEY = 'recstudio_teleprompter_v1'
const LEGACY_STORAGE_KEY = 'recodely_teleprompter_v1'

const DEFAULT_PREFS: TeleprompterPrefs = {
  script:
    'Welcome to this demo!\n\nToday I want to show you how fast and effortless our new workflow is.\n\n1. Start by opening the dashboard.\n2. Trigger the action and highlight the key results.\n3. Wrap up with a clear call to action.',
  speed: 36,
  fontSize: 20,
  opacity: 0.9,
}

function loadPrefs(): TeleprompterPrefs {
  try {
    let raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      raw = localStorage.getItem(LEGACY_STORAGE_KEY)
      if (raw) {
        try {
          localStorage.setItem(STORAGE_KEY, raw)
        } catch {
          // ignore
        }
      }
    }
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw) as Partial<TeleprompterPrefs>
    return {
      script: typeof parsed.script === 'string' ? parsed.script : DEFAULT_PREFS.script,
      speed:
        typeof parsed.speed === 'number' && Number.isFinite(parsed.speed)
          ? Math.max(10, Math.min(120, parsed.speed))
          : DEFAULT_PREFS.speed,
      fontSize:
        typeof parsed.fontSize === 'number' && Number.isFinite(parsed.fontSize)
          ? Math.max(14, Math.min(34, parsed.fontSize))
          : DEFAULT_PREFS.fontSize,
      opacity:
        typeof parsed.opacity === 'number' && Number.isFinite(parsed.opacity)
          ? Math.max(0.35, Math.min(0.98, parsed.opacity))
          : DEFAULT_PREFS.opacity,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export default function TeleprompterWindow() {
  const [prefs, setPrefs] = useState<TeleprompterPrefs>(() => loadPrefs())
  const [scrolling, setScrolling] = useState(false)
  const textAreaRef = useRef<HTMLTextAreaElement | null>(null)
  const scrollAccumRef = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
      } catch {
        // ignore storage quota errors
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
      } catch {
        // ignore storage quota errors
      }
    }
  }, [prefs])

  // Smooth auto-scroll via requestAnimationFrame
  useEffect(() => {
    if (!scrolling) return
    const initEl = textAreaRef.current
    if (!initEl || initEl.scrollHeight - initEl.clientHeight <= 0) {
      setScrolling(false)
      return
    }
    let rafId = 0
    let last = performance.now()
    scrollAccumRef.current = initEl.scrollTop

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const el = textAreaRef.current
      if (el) {
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight)
        if (maxScroll <= 0) {
          setScrolling(false)
          return
        }
        scrollAccumRef.current = Math.min(maxScroll, scrollAccumRef.current + prefs.speed * dt)
        el.scrollTop = scrollAccumRef.current
        if (scrollAccumRef.current >= maxScroll - 0.5) {
          setScrolling(false)
          return
        }
      }
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [scrolling, prefs.speed])

  const handleResetTop = () => {
    setScrolling(false)
    scrollAccumRef.current = 0
    if (textAreaRef.current) {
      textAreaRef.current.scrollTop = 0
    }
  }

  return (
    <div className="studio-light-root h-screen w-screen p-1.5 bg-transparent select-none">
      <div
        style={
          {
            '--teleprompter-alpha': String(prefs.opacity),
            '--teleprompter-alpha-light': String(Math.min(0.98, Math.max(0.84, prefs.opacity))),
          } as React.CSSProperties
        }
        className="theme-teleprompter-card h-full w-full backdrop-blur-2xl border border-white/10 rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#F5F5F7]"
      >
        {/* Top Draggable Bar */}
        <div className="h-10 px-3 border-b border-white/[0.08] flex items-center justify-between gap-2 drag-region shrink-0">
          <div className="flex items-center gap-2 text-[11.5px] font-medium text-[#EBEBF5]/80 min-w-0">
            <GripHorizontal className="w-3.5 h-3.5 text-[#EBEBF5]/40 shrink-0" />
            <span className="truncate">Teleprompter</span>
            <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#30D158]/15 border border-[#30D158]/30 text-[10px] text-[#30D158] shrink-0">
              <EyeOff className="w-2.5 h-2.5" />
              Hidden in Capture
            </span>
          </div>

          <div className="flex items-center gap-1 no-drag shrink-0">
            <button
              type="button"
              onClick={() => setScrolling((v) => !v)}
              title={scrolling ? 'Pause Auto-Scroll' : 'Start Auto-Scroll'}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium flex items-center gap-1 border transition-colors ${
                scrolling
                  ? 'bg-[var(--accent)] border-[var(--accent-border)] text-[var(--accent-fg)]'
                  : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/[0.08] text-[#F5F5F7]'
              }`}
            >
              {scrolling ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{scrolling ? 'Pause' : 'Scroll'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetTop}
              title="Reset Scroll to Top"
              className="w-7 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[#EBEBF5]/75 hover:text-white flex items-center justify-center transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => window.electronAPI?.closeTeleprompter?.()}
              title="Close Teleprompter"
              className="w-7 h-7 rounded-lg hover:bg-[#FF453A]/85 text-[#EBEBF5]/60 hover:text-white flex items-center justify-center transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Controls Strip */}
        <div className="px-3 py-2 border-b border-white/[0.06] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-[#EBEBF5]/70 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[120px]">
            <span className="shrink-0">Speed</span>
            <StudioSlider
              compact
              min={10}
              max={120}
              step={2}
              value={prefs.speed}
              snapPoints={[10, 36, 65, 92, 120]}
              onChange={(val) => setPrefs((p) => ({ ...p, speed: Math.round(val) }))}
              className="flex-1 min-w-[56px]"
              ariaLabel="Teleprompter Speed"
            />
            <span className="font-mono tabular-nums w-7 text-right text-white/80">
              {prefs.speed}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[110px]">
            <span className="shrink-0">Size</span>
            <StudioSlider
              compact
              min={14}
              max={34}
              step={1}
              value={prefs.fontSize}
              snapPoints={[14, 20, 26, 34]}
              onChange={(val) => setPrefs((p) => ({ ...p, fontSize: Math.round(val) }))}
              className="flex-1 min-w-[56px]"
              ariaLabel="Teleprompter Font Size"
            />
            <span className="font-mono tabular-nums w-7 text-right text-white/80">
              {prefs.fontSize}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-1 min-w-[110px]">
            <span className="shrink-0">Glass</span>
            <StudioSlider
              compact
              min={35}
              max={98}
              step={1}
              value={Math.round(prefs.opacity * 100)}
              snapPoints={[35, 55, 75, 90, 98]}
              onChange={(val) => setPrefs((p) => ({ ...p, opacity: Math.round(val) / 100 }))}
              className="flex-1 min-w-[56px]"
              ariaLabel="Teleprompter Glass Opacity"
            />
            <span className="font-mono tabular-nums w-8 text-right text-white/80">
              {Math.round(prefs.opacity * 100)}%
            </span>
          </div>
        </div>

        {/* Editable Script Area */}
        <textarea
          ref={textAreaRef}
          value={prefs.script}
          onChange={(e) => setPrefs((p) => ({ ...p, script: e.target.value }))}
          onScroll={() => {
            if (textAreaRef.current) {
              scrollAccumRef.current = textAreaRef.current.scrollTop
            }
          }}
          onWheel={() => {
            if (textAreaRef.current) {
              scrollAccumRef.current = textAreaRef.current.scrollTop
            }
          }}
          placeholder="Paste or type your talking points here…"
          style={{ fontSize: `${prefs.fontSize}px` }}
          className="flex-1 w-full bg-transparent px-4 py-3 text-white/95 leading-[1.55] resize-none focus:outline-none select-text placeholder:text-white/25"
        />
      </div>
    </div>
  )
}
