import { spawn, type ChildProcess } from 'child_process'

export type HardwareEncoderId =
  | 'h264_nvenc'
  | 'h264_qsv'
  | 'h264_amf'
  | 'h264_mf'
  | 'h264_videotoolbox'
  | 'libx264'

export interface HardwareEncoderInfo {
  available: boolean
  encoder: HardwareEncoderId
  label: string
}

interface EncoderCandidate {
  encoder: Exclude<HardwareEncoderId, 'libx264'>
  label: string
  pixFmt: 'yuv420p' | 'nv12'
  extraArgs?: string[]
  logLevel?: 'error' | 'info'
}

const GPU_CANDIDATES: EncoderCandidate[] =
  process.platform === 'darwin'
    ? [
        {
          encoder: 'h264_videotoolbox',
          label: 'Apple VideoToolbox',
          pixFmt: 'yuv420p',
          logLevel: 'error',
        },
      ]
    : [
        {
          encoder: 'h264_nvenc',
          label: 'NVIDIA NVENC',
          pixFmt: 'yuv420p',
          logLevel: 'error',
        },
        {
          encoder: 'h264_qsv',
          label: 'Intel QuickSync',
          pixFmt: 'yuv420p',
          logLevel: 'error',
        },
        {
          encoder: 'h264_amf',
          label: 'AMD AMF',
          pixFmt: 'yuv420p',
          logLevel: 'error',
        },
        // Windows Media Foundation hardware H.264 MFT (supports NVIDIA NVENC even on older driver API 11.x)
        ...(process.platform === 'win32'
          ? [
              {
                encoder: 'h264_mf' as const,
                label: 'Hardware GPU (MediaFoundation)',
                pixFmt: 'nv12' as const,
                extraArgs: ['-hw_encoding', 'true'],
                logLevel: 'info' as const,
              },
            ]
          : []),
      ]

const CPU_FALLBACK_INFO: HardwareEncoderInfo = {
  available: false,
  encoder: 'libx264',
  label: 'CPU (x264)',
}

export interface DetectHardwareEncoderOptions {
  trackProcess?: (proc: ChildProcess) => void
  terminateProcess?: (proc: ChildProcess, force?: boolean) => void
  timeoutMs?: number
  logResult?: boolean
}

let cachedResult: HardwareEncoderInfo | null = null
let inflightProbe: Promise<HardwareEncoderInfo> | null = null
let hasLoggedActiveEncoder = false

function summarizeStderr(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return 'non-zero exit code'
  // Prefer the first meaningful error line over generic trailing summary lines
  const specific = lines.find(
    (l) =>
      !/^(Error while|Nothing was written|Conversion failed)/i.test(l) &&
      /(driver|api|mfx|dll|cannot|failed|not supported|not found|unknown encoder|no nvenc|format negotiation)/i.test(
        l
      )
  )
  return (specific ?? lines[0]).slice(0, 220)
}

function resolveMediaFoundationLabel(stderrText: string): { ok: boolean; label: string; reason?: string } {
  const match = /MFT name:\s*'([^']+)'/i.exec(stderrText)
  const mftName = match?.[1]?.trim() ?? ''
  if (/microsoft/i.test(mftName)) {
    return { ok: false, label: '', reason: `selected software MFT (${mftName})` }
  }
  if (/nvidia|nvenc/i.test(mftName)) {
    return { ok: true, label: 'NVIDIA NVENC (MF)' }
  }
  if (/intel|qsv|quick\s*sync/i.test(mftName)) {
    return { ok: true, label: 'Intel QuickSync (MF)' }
  }
  if (/amd|radeon|amf/i.test(mftName)) {
    return { ok: true, label: 'AMD AMF (MF)' }
  }
  return { ok: true, label: mftName ? `GPU (${mftName})` : 'Hardware GPU (MF)' }
}

function probeSingleEncoder(
  ffmpegBin: string,
  candidate: EncoderCandidate,
  opts: DetectHardwareEncoderOptions
): Promise<{ ok: boolean; label: string; reason?: string }> {
  const timeoutMs = opts.timeoutMs ?? 5000
  return new Promise((resolve) => {
    let settled = false
    let stderrBuf = ''
    const finish = (res: { ok: boolean; label: string; reason?: string }) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(res)
    }

    let proc: ChildProcess
    try {
      const args = [
        '-hide_banner',
        '-loglevel', candidate.logLevel ?? 'error',
        '-f', 'lavfi',
        '-i', 'color=c=black:s=256x256:d=0.1',
        '-frames:v', '1',
        '-pix_fmt', candidate.pixFmt,
        '-c:v', candidate.encoder,
        ...(candidate.extraArgs ?? []),
        '-f', 'null',
        '-',
      ]
      proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
      opts.trackProcess?.(proc)
    } catch (err) {
      resolve({
        ok: false,
        label: candidate.label,
        reason: err instanceof Error ? err.message : String(err),
      })
      return
    }

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString()
      if (stderrBuf.length > 6000) {
        stderrBuf = stderrBuf.slice(-6000)
      }
    })

    const timer = setTimeout(() => {
      try {
        if (opts.terminateProcess) {
          opts.terminateProcess(proc, true)
        } else {
          proc.kill('SIGKILL')
        }
      } catch {
        // ignore
      }
      finish({ ok: false, label: candidate.label, reason: `timed out after ${timeoutMs}ms` })
    }, timeoutMs)

    proc.on('error', (err) => {
      finish({
        ok: false,
        label: candidate.label,
        reason: err instanceof Error ? err.message : String(err),
      })
    })

    proc.on('close', (code) => {
      if (code === 0) {
        if (candidate.encoder === 'h264_mf') {
          const mfRes = resolveMediaFoundationLabel(stderrBuf)
          finish(
            mfRes.ok
              ? { ok: true, label: mfRes.label }
              : { ok: false, label: candidate.label, reason: mfRes.reason }
          )
          return
        }
        finish({ ok: true, label: candidate.label })
      } else {
        finish({ ok: false, label: candidate.label, reason: summarizeStderr(stderrBuf) })
      }
    })
  })
}

export function getCachedHardwareEncoderInfo(): HardwareEncoderInfo | null {
  return cachedResult
}

export async function detectHardwareEncoder(
  ffmpegBin: string,
  opts: DetectHardwareEncoderOptions = {}
): Promise<HardwareEncoderInfo> {
  if (cachedResult) return cachedResult
  if (inflightProbe) return inflightProbe

  inflightProbe = (async (): Promise<HardwareEncoderInfo> => {
    if (opts.logResult !== false) {
      console.log(`[HardwareEncoder] ffmpegPath=${ffmpegBin}`)
    }
    let detected: HardwareEncoderInfo = CPU_FALLBACK_INFO
    for (const candidate of GPU_CANDIDATES) {
      const probe = await probeSingleEncoder(ffmpegBin, candidate, opts)
      if (probe.ok) {
        detected = {
          available: true,
          encoder: candidate.encoder,
          label: probe.label,
        }
        break
      }
      if (opts.logResult !== false) {
        console.log(`[HardwareEncoder] ${candidate.encoder} failed: ${probe.reason || 'unavailable'}`)
      }
    }
    cachedResult = detected
    if (opts.logResult !== false && !hasLoggedActiveEncoder) {
      hasLoggedActiveEncoder = true
      console.log(`[HardwareEncoder] Active: ${detected.label} (${detected.encoder})`)
    }
    return detected
  })().finally(() => {
    inflightProbe = null
  })

  return inflightProbe
}

export function getRecordingEncoderArgs(encoder: HardwareEncoderId, cpuThreads?: number): string[] {
  switch (encoder) {
    case 'h264_nvenc':
      return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-tune', 'll', '-rc', 'vbr', '-cq', '20', '-pix_fmt', 'yuv420p']
    case 'h264_qsv':
      return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '20', '-pix_fmt', 'yuv420p']
    case 'h264_amf':
      return ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '20', '-pix_fmt', 'yuv420p']
    case 'h264_mf':
      return ['-c:v', 'h264_mf', '-hw_encoding', 'true', '-rate_control', 'quality', '-quality', '75', '-pix_fmt', 'nv12']
    case 'h264_videotoolbox':
      return ['-c:v', 'h264_videotoolbox', '-b:v', '12M', '-maxrate', '18M', '-bufsize', '24M', '-profile:v', 'high', '-allow_sw', '1', '-pix_fmt', 'yuv420p']
    case 'libx264':
    default:
      return [
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '20',
        '-threads', String(cpuThreads && cpuThreads > 0 ? cpuThreads : 0),
        '-pix_fmt', 'yuv420p',
      ]
  }
}

export function getExportEncoderArgs(encoder: HardwareEncoderId, cpuThreads?: number): string[] {
  switch (encoder) {
    case 'h264_nvenc':
      return ['-c:v', 'h264_nvenc', '-preset', 'p4', '-rc', 'vbr', '-cq', '20', '-pix_fmt', 'yuv420p']
    case 'h264_qsv':
      return ['-c:v', 'h264_qsv', '-preset', 'veryfast', '-global_quality', '20', '-pix_fmt', 'yuv420p']
    case 'h264_amf':
      return ['-c:v', 'h264_amf', '-quality', 'speed', '-rc', 'cqp', '-qp_i', '20', '-qp_p', '20', '-pix_fmt', 'yuv420p']
    case 'h264_mf':
      return ['-c:v', 'h264_mf', '-hw_encoding', 'true', '-rate_control', 'quality', '-quality', '78', '-pix_fmt', 'nv12']
    case 'h264_videotoolbox':
      return ['-c:v', 'h264_videotoolbox', '-b:v', '12M', '-maxrate', '18M', '-bufsize', '24M', '-profile:v', 'high', '-allow_sw', '1', '-pix_fmt', 'yuv420p']
    case 'libx264':
    default:
      return [
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-tune', 'zerolatency',
        '-crf', '19',
        '-threads', String(cpuThreads && cpuThreads > 0 ? cpuThreads : 0),
        '-pix_fmt', 'yuv420p',
      ]
  }
}
