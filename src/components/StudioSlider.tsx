import React, { useCallback, useMemo, useRef, useState } from 'react'

export interface StudioSliderProps {
  min: number
  max: number
  step?: number
  value: number
  onChange: (value: number) => void
  onCommit?: (value: number) => void
  label?: string
  valueLabel?: string
  snapPoints?: number[]
  centered?: boolean
  compact?: boolean
  disabled?: boolean
  className?: string
  title?: string
  ariaLabel?: string
}

function getStepPrecision(step: number): number {
  const str = String(step)
  const dot = str.indexOf('.')
  if (dot === -1) return 0
  return Math.min(6, str.length - dot - 1)
}

function quantizeToStep(raw: number, min: number, max: number, step: number): number {
  const clamped = Math.max(min, Math.min(max, raw))
  const precision = getStepPrecision(step)
  const steps = Math.round((clamped - min) / step)
  const next = Math.max(min, Math.min(max, min + steps * step))
  return Number(next.toFixed(precision))
}

export default function StudioSlider({
  min,
  max,
  step = 1,
  value,
  onChange,
  onCommit,
  label,
  valueLabel,
  snapPoints,
  centered = false,
  compact = false,
  disabled = false,
  className = '',
  title,
  ariaLabel,
}: StudioSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const latestValRef = useRef(value)
  latestValRef.current = value

  const span = Math.max(0.0001, max - min)
  const clampedValue = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min))
  const pct = Math.max(0, Math.min(100, ((clampedValue - min) / span) * 100))

  const midVal = centered && min < 0 && max > 0 ? 0 : min + span * 0.5
  const midPct = Math.max(0, Math.min(100, ((midVal - min) / span) * 100))

  const resolvedSnapPoints = useMemo(() => {
    if (Array.isArray(snapPoints) && snapPoints.length > 0) {
      const seen = new Set<number>()
      return snapPoints
        .filter((v) => Number.isFinite(v) && v >= min && v <= max)
        .map((v) => Number(v.toFixed(getStepPrecision(step))))
        .filter((v) => {
          if (seen.has(v)) return false
          seen.add(v)
          return true
        })
        .sort((a, b) => a - b)
    }

    const stopCount = compact ? 3 : 5
    const seen = new Set<number>()
    const out: number[] = []
    for (let i = 0; i < stopCount; i++) {
      const raw = min + (span * i) / (stopCount - 1)
      const q = i === 0 ? min : i === stopCount - 1 ? max : quantizeToStep(raw, min, max, step)
      if (!seen.has(q)) {
        seen.add(q)
        out.push(q)
      }
    }
    return out
  }, [snapPoints, min, max, span, step, compact])

  const resolveValueAtClientX = useCallback(
    (clientX: number): number => {
      const el = trackRef.current
      if (!el) return latestValRef.current
      const rect = el.getBoundingClientRect()
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))

      // Magnetic snap when dragging within 3.5% of a snap-point detent
      let bestSnap: number | null = null
      let bestDist = Infinity
      for (const sp of resolvedSnapPoints) {
        const spRatio = (sp - min) / span
        const dist = Math.abs(ratio - spRatio)
        if (dist <= 0.035 && dist < bestDist) {
          bestDist = dist
          bestSnap = sp
        }
      }
      if (bestSnap !== null) return bestSnap

      return quantizeToStep(min + ratio * span, min, max, step)
    },
    [resolvedSnapPoints, min, max, span, step]
  )

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0) return
    e.preventDefault()
    e.stopPropagation()
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // ignore
    }
    setDragging(true)
    const next = resolveValueAtClientX(e.clientX)
    latestValRef.current = next
    onChange(next)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || disabled) return
    const next = resolveValueAtClientX(e.clientX)
    if (next !== latestValRef.current) {
      latestValRef.current = next
      onChange(next)
    }
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setDragging(false)
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // ignore
    }
    onCommit?.(latestValRef.current)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    let next: number | null = null
    const precision = getStepPrecision(step)
    const bigStep = step * 5
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      next = Math.min(max, Number((clampedValue + step).toFixed(precision)))
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      next = Math.max(min, Number((clampedValue - step).toFixed(precision)))
    } else if (e.key === 'PageUp') {
      next = Math.min(max, Number((clampedValue + bigStep).toFixed(precision)))
    } else if (e.key === 'PageDown') {
      next = Math.max(min, Number((clampedValue - bigStep).toFixed(precision)))
    } else if (e.key === 'Home') {
      next = min
    } else if (e.key === 'End') {
      next = max
    }
    if (next === null) return
    e.preventDefault()
    if (next !== clampedValue) {
      latestValRef.current = next
      onChange(next)
      onCommit?.(next)
    }
  }

  const fillLeftPct = centered ? Math.min(pct, midPct) : 0
  const fillWidthPct = centered ? Math.abs(pct - midPct) : pct

  return (
    <div
      className={`${compact ? 'inline-flex items-center' : 'space-y-2 py-0.5'} select-none ${
        disabled ? 'opacity-45 pointer-events-none' : ''
      } ${className}`}
      title={title}
    >
      {!compact && label && (
        <div className="flex items-center justify-between gap-2">
          <span className="studio-slider-label text-[12px] font-medium truncate">{label}</span>
          {valueLabel !== undefined && (
            <span className="studio-slider-value-pill font-mono tabular-nums text-[11px] font-medium px-2 py-[2px] rounded-full shrink-0">
              {valueLabel}
            </span>
          )}
        </div>
      )}

      <div
        ref={trackRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={ariaLabel || label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clampedValue}
        aria-disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={handleKeyDown}
        className={`group/slider relative w-full flex items-center cursor-pointer touch-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-border)] rounded-full ${
          compact ? 'h-4' : 'h-5'
        }`}
      >
        {/* Flat Slim Track */}
        <div
          className={`studio-slider-track relative w-full rounded-full ${
            compact ? 'h-[4px]' : 'h-[5px]'
          }`}
        >
          {/* Electric Blue -> Cyan Active Fill */}
          <div
            className="studio-slider-fill absolute top-0 bottom-0 rounded-full"
            style={{
              left: `${fillLeftPct}%`,
              width: `${fillWidthPct}%`,
            }}
          />

          {/* Snap-Point Detent Dots */}
          {resolvedSnapPoints.map((sp) => {
            const dotPct = ((sp - min) / span) * 100
            const isActiveDot = centered
              ? dotPct >= Math.min(pct, midPct) - 0.35 && dotPct <= Math.max(pct, midPct) + 0.35
              : dotPct <= pct + 0.35
            return (
              <button
                key={sp}
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onMouseDown={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  e.preventDefault()
                  latestValRef.current = sp
                  onChange(sp)
                  onCommit?.(sp)
                }}
                style={{ left: `${dotPct}%` }}
                className={`studio-slider-dot absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-120 hover:scale-125 ${
                  compact ? 'w-[4px] h-[4px]' : 'w-[5px] h-[5px]'
                } ${isActiveDot ? 'is-active' : ''}`}
              />
            )
          })}
        </div>

        {/* Translucent Frosted-Glass Thumb + Solid Pure White Center Dot */}
        <div
          style={{ left: `${pct}%` }}
          className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 z-10"
        >
          <div
            className={`studio-slider-thumb rounded-full flex items-center justify-center transition-transform duration-120 ${
              compact ? 'w-[14px] h-[14px]' : 'w-[18px] h-[18px]'
            } ${dragging ? 'scale-110 is-dragging' : 'group-hover/slider:scale-110'}`}
          >
            <span
              className={`rounded-full bg-white shadow-sm ${
                compact ? 'w-[5px] h-[5px]' : 'w-[6px] h-[6px]'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
