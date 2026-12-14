import { useState } from 'react'
import { AlertTriangle, Check, Cpu, Gauge, Sparkles } from 'lucide-react'

export type PerformanceMode = 'normal' | 'advanced'

export interface PerformanceModeSpecs {
  ramGB: number
  cpuCores: number
  gpuLabel: string
}

interface PerformanceModeModalProps {
  recommendedMode: PerformanceMode
  specs: PerformanceModeSpecs
  onComplete: (mode: PerformanceMode) => Promise<void> | void
}

export default function PerformanceModeModal({
  recommendedMode,
  specs,
  onComplete,
}: PerformanceModeModalProps) {
  const [selected, setSelected] = useState<PerformanceMode>(recommendedMode)
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleContinue = async () => {
    if (saving) return
    setSaving(true)
    setErrorMsg(null)
    try {
      await onComplete(selected)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save Performance Mode preference.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-[660px] max-h-[90vh] overflow-y-auto rounded-[14px] bento-island bg-[#111215] border border-white/[0.10] shadow-[0_28px_80px_rgba(0,0,0,0.78)] text-[#F4F4F6]">
        {/* Header */}
        <div className="px-5 pt-5 pb-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-[8px] bg-white/[0.08] border border-white/15 flex items-center justify-center text-white shrink-0">
              <Gauge className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[16px] font-semibold tracking-tight text-white">
                Choose Your Performance Mode
              </h2>
              <p className="text-[11.5px] text-[#8B8E98] mt-0.5 flex items-center gap-1.5 font-mono min-w-0">
                <Cpu className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  Detected: {specs.ramGB} GB RAM · {specs.cpuCores} Cores · {specs.gpuLabel}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Side-by-side Mode Cards */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Card 1: Normal Mode */}
          <button
            type="button"
            onClick={() => setSelected('normal')}
            className={`text-left rounded-[12px] p-4 border transition-colors flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
              selected === 'normal'
                ? 'bg-[#1A1C20] border-white/55 ring-1 ring-white/25'
                : 'bg-[#15171B] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-semibold text-white">Normal Mode</div>
                  <div className="text-[11px] font-mono text-[#8B8E98] mt-0.5">Low-End PC</div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    selected === 'normal'
                      ? 'keep-ink-text bg-white border-white text-[#090A0C]'
                      : 'border-white/25 bg-transparent'
                  }`}
                >
                  {selected === 'normal' && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
                <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-[5px] bg-white/[0.07] text-[#F4F4F6]/85 border border-white/[0.08]">
                  Lightweight
                </span>
                {recommendedMode === 'normal' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30">
                    Recommended
                  </span>
                )}
              </div>

              <ul className="mt-3 space-y-1.5 text-[12px] text-[#F4F4F6]/75 leading-snug">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Smooth 30fps screen &amp; audio recording</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Basic corner webcam overlay &amp; cloud AI Captions</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Simple trim/cut editing &amp; cool reliable export</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Zero heavy effects or background CPU load</span>
                </li>
              </ul>
            </div>
          </button>

          {/* Card 2: Advanced Mode */}
          <button
            type="button"
            onClick={() => setSelected('advanced')}
            className={`text-left rounded-[12px] p-4 border transition-colors flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 ${
              selected === 'advanced'
                ? 'bg-[#1A1C20] border-white/55 ring-1 ring-white/25'
                : 'bg-[#15171B] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[13.5px] font-semibold text-white flex items-center gap-1.5">
                    <span>Advanced Mode</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  </div>
                  <div className="text-[11px] font-mono text-[#8B8E98] mt-0.5">High-End / Pro</div>
                </div>
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    selected === 'advanced'
                      ? 'keep-ink-text bg-white border-white text-[#090A0C]'
                      : 'border-white/25 bg-transparent'
                  }`}
                >
                  {selected === 'advanced' && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-2.5">
                <span className="text-[10px] font-mono font-medium px-1.5 py-0.5 rounded-[5px] bg-white/[0.08] text-[#D4D4D8] border border-white/15">
                  Full Studio
                </span>
                {recommendedMode === 'advanced' && (
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-[5px] bg-[#34D399]/14 text-[#34D399] border border-[#34D399]/30">
                    Recommended
                  </span>
                )}
              </div>

              <ul className="mt-3 space-y-1.5 text-[12px] text-[#F4F4F6]/75 leading-snug">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Auto-Zoom, Motion Presets &amp; Timeline Blur Boxes</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>Full-Cam transitions &amp; Live Screen Laser Pen</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#8E929B] mt-1.5 shrink-0" />
                  <span>60fps recording, GPU Acceleration &amp; full visuals</span>
                </li>
              </ul>
            </div>

            <div className="mt-3 rounded-[8px] px-2.5 py-1.5 bg-[#F59E0B]/12 border border-[#F59E0B]/30 text-[11px] text-[#FCD34D] leading-snug flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#F59E0B]" />
              <span>
                Warning: Choosing Advanced Mode on a low-end PC may cause overheating, lag, or slow
                exports.
              </span>
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-[#0D0E11] border-t border-white/[0.08] space-y-2">
          {errorMsg && (
            <p className="text-[11.5px] text-[#FF3B4E] font-medium">{errorMsg}</p>
          )}
          <div className="flex items-center justify-between gap-4">
            <p className="text-[11.5px] text-[#8B8E98]">
              You can switch modes anytime later in Settings → General.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={handleContinue}
              className="btn-studio-primary h-[30px] px-4 text-[13px]"
            >
              {saving ? 'Applying…' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
