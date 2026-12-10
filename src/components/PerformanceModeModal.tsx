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
    <div className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-6 select-none">
      <div className="w-full max-w-[680px] max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121418] border border-white/[0.10] shadow-[0_24px_64px_rgba(0,0,0,0.65)] text-[#F5F5F7]">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 border-b border-white/[0.07]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-[#60A5FA] shrink-0">
              <Gauge className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-white">
                Choose Your Performance Mode
              </h2>
              <p className="text-[12px] text-[#EBEBF5]/55 mt-0.5 flex items-center gap-1.5 font-mono min-w-0">
                <Cpu className="w-3.5 h-3.5 text-[#EBEBF5]/45 shrink-0" />
                <span className="truncate">
                  Detected: {specs.ramGB} GB RAM • {specs.cpuCores} Cores • {specs.gpuLabel}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Side-by-side Mode Cards */}
        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Card 1: Normal Mode */}
          <button
            type="button"
            onClick={() => setSelected('normal')}
            className={`text-left rounded-2xl p-4 border transition-all flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              selected === 'normal'
                ? 'bg-[#181B22] border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'bg-[#15171C] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[14.5px] font-semibold text-white">Normal Mode</div>
                  <div className="text-[11.5px] text-[#EBEBF5]/50 mt-0.5">Low-End PC</div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    selected === 'normal'
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'border-white/20 bg-transparent'
                  }`}
                >
                  {selected === 'normal' && <Check className="w-3 h-3" strokeWidth={2.75} />}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-3">
                <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white/[0.07] text-[#EBEBF5]/85 border border-white/[0.08]">
                  Lightweight
                </span>
                {recommendedMode === 'normal' && (
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30">
                    Recommended
                  </span>
                )}
              </div>

              <ul className="mt-3.5 space-y-1.5 text-[12px] text-[#EBEBF5]/72 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Smooth 30fps screen &amp; audio recording</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Basic corner webcam overlay &amp; cloud AI Captions</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Simple trim/cut editing &amp; cool reliable export</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Zero heavy effects or background CPU load</span>
                </li>
              </ul>
            </div>
          </button>

          {/* Card 2: Advanced Mode */}
          <button
            type="button"
            onClick={() => setSelected('advanced')}
            className={`text-left rounded-2xl p-4 border transition-all flex flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 ${
              selected === 'advanced'
                ? 'bg-[#181B22] border-[#2563EB] ring-1 ring-[#2563EB]/40'
                : 'bg-[#15171C] border-white/[0.08] hover:border-white/20'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[14.5px] font-semibold text-white flex items-center gap-1.5">
                    <span>Advanced Mode</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
                  </div>
                  <div className="text-[11.5px] text-[#EBEBF5]/50 mt-0.5">High-End / Pro</div>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    selected === 'advanced'
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'border-white/20 bg-transparent'
                  }`}
                >
                  {selected === 'advanced' && <Check className="w-3 h-3" strokeWidth={2.75} />}
                </div>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap mt-3">
                <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-[#2563EB]/15 text-[#93C5FD] border border-[#2563EB]/30">
                  Full Studio
                </span>
                {recommendedMode === 'advanced' && (
                  <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-full bg-[#30D158]/15 text-[#30D158] border border-[#30D158]/30">
                    Recommended
                  </span>
                )}
              </div>

              <ul className="mt-3.5 space-y-1.5 text-[12px] text-[#EBEBF5]/72 leading-relaxed">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Auto-Zoom, Motion Presets &amp; Timeline Blur Boxes</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>Full-Cam transitions &amp; Live Screen Laser Pen</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#60A5FA] mt-1.5 shrink-0" />
                  <span>60fps recording, GPU Acceleration &amp; full visuals</span>
                </li>
              </ul>
            </div>

            <div className="mt-4 rounded-xl px-2.5 py-2 bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[11px] text-[#FCD34D] leading-snug flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#FBBF24]" />
              <span>
                Warning: Choosing Advanced Mode on a low-end PC may cause overheating, lag, or slow
                exports.
              </span>
            </div>
          </button>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-[#0E1014] border-t border-white/[0.07] space-y-2">
          {errorMsg && (
            <p className="text-[11.5px] text-red-400 font-medium">{errorMsg}</p>
          )}
          <div className="flex items-center justify-between gap-4">
            <p className="text-[11.5px] text-[#EBEBF5]/45">
              You can switch modes anytime later in Settings → General.
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={handleContinue}
              className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60"
            >
              {saving ? 'Applying…' : 'Continue'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
