import { app } from 'electron'
import fs from 'fs'
import os from 'os'
import path from 'path'
import type { HardwareEncoderInfo } from './hardwareEncoder'

export type PerformanceMode = 'normal' | 'advanced'

export interface PerformanceModeSpecs {
  ramGB: number
  cpuCores: number
  gpuLabel: string
}

export interface PerformanceModeInfo {
  mode: PerformanceMode
  savedMode: PerformanceMode | null
  needsOnboarding: boolean
  recommendedMode: PerformanceMode
  specs: PerformanceModeSpecs
}

interface PersistedPerformanceModeFile {
  mode: PerformanceMode | null
}

let cachedSavedMode: PerformanceMode | null = null
let cachedNeedsOnboarding = true
let hasInitializedFromDisk = false

export function getPerformanceModeFilePath(): string {
  return path.join(app.getPath('userData'), 'performance-mode.json')
}

export function getSystemRamGB(): number {
  return Math.max(1, Math.round(os.totalmem() / (1024 * 1024 * 1024)))
}

export function getSystemCpuCores(): number {
  return Math.max(1, os.cpus()?.length || 2)
}

export function getSafeNormalCpuThreads(): number {
  return Math.max(2, getSystemCpuCores() - 2)
}

export function computeRecommendedPerformanceMode(
  ramGB: number,
  cpuCores: number,
  gpuAvailable: boolean
): PerformanceMode {
  if (ramGB >= 12 && (gpuAvailable || cpuCores >= 8)) {
    return 'advanced'
  }
  return 'normal'
}

/**
 * Synchronously read performance-mode.json before creating Electron windows
 * so every subsequent launch boots straight into the persisted mode.
 */
export function initPerformanceModeSync(): {
  savedMode: PerformanceMode | null
  needsOnboarding: boolean
} {
  if (hasInitializedFromDisk) {
    return { savedMode: cachedSavedMode, needsOnboarding: cachedNeedsOnboarding }
  }
  hasInitializedFromDisk = true
  try {
    const filePath = getPerformanceModeFilePath()
    if (!fs.existsSync(filePath)) {
      cachedSavedMode = null
      cachedNeedsOnboarding = true
      return { savedMode: null, needsOnboarding: true }
    }
    const raw = fs.readFileSync(filePath, 'utf-8')
    const parsed = JSON.parse(raw) as Partial<PersistedPerformanceModeFile> | null
    if (parsed?.mode === 'normal' || parsed?.mode === 'advanced') {
      cachedSavedMode = parsed.mode
      cachedNeedsOnboarding = false
    } else {
      cachedSavedMode = null
      cachedNeedsOnboarding = true
    }
  } catch (err) {
    console.warn('[PerformanceMode] Failed to read performance-mode.json:', err)
    cachedSavedMode = null
    cachedNeedsOnboarding = true
  }
  return { savedMode: cachedSavedMode, needsOnboarding: cachedNeedsOnboarding }
}

export function needsPerformanceOnboarding(): boolean {
  if (!hasInitializedFromDisk) initPerformanceModeSync()
  return cachedNeedsOnboarding
}

export function getActivePerformanceMode(): PerformanceMode {
  if (!hasInitializedFromDisk) initPerformanceModeSync()
  if (cachedSavedMode) return cachedSavedMode
  // Before onboarding completes, default safely based on RAM/CPU
  const ramGB = getSystemRamGB()
  const cpuCores = getSystemCpuCores()
  return ramGB >= 12 && cpuCores >= 8 ? 'advanced' : 'normal'
}

export function isNormalPerformanceMode(): boolean {
  return getActivePerformanceMode() === 'normal'
}

export function savePerformanceModeSync(mode: PerformanceMode): void {
  const safeMode: PerformanceMode = mode === 'normal' ? 'normal' : 'advanced'
  const filePath = getPerformanceModeFilePath()
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const payload: PersistedPerformanceModeFile = { mode: safeMode }
  fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf-8')
  cachedSavedMode = safeMode
  cachedNeedsOnboarding = false
  hasInitializedFromDisk = true
  console.log(`[PerformanceMode] Saved mode="${safeMode}" to ${filePath}`)
}

export function buildPerformanceModeInfo(gpuInfo: HardwareEncoderInfo): PerformanceModeInfo {
  if (!hasInitializedFromDisk) initPerformanceModeSync()
  const ramGB = getSystemRamGB()
  const cpuCores = getSystemCpuCores()
  const recommendedMode = computeRecommendedPerformanceMode(ramGB, cpuCores, gpuInfo.available)
  const gpuLabel = gpuInfo.available ? gpuInfo.label : 'CPU Only'
  return {
    mode: cachedSavedMode ?? recommendedMode,
    savedMode: cachedSavedMode,
    needsOnboarding: cachedNeedsOnboarding,
    recommendedMode,
    specs: {
      ramGB,
      cpuCores,
      gpuLabel,
    },
  }
}
