import { PanelLeft, PictureInPicture2, Search, Settings } from 'lucide-react'
import { APP_NAME } from '../constants/brand'

export type MainWorkspaceView = 'capture' | 'library'

interface TitleBarProps {
  activeView: MainWorkspaceView
  onChangeView: (view: MainWorkspaceView) => void
  sidebarOpen?: boolean
  onToggleSidebar?: () => void
  onOpenCommandPalette: () => void
  onLaunchFloatingDock?: () => void
  onOpenSettings?: () => void
}

export function WindowControls() {
  const api = window.electronAPI

  return (
    <div
      className="no-drag flex items-center gap-0.5 shrink-0"
      aria-label="Window controls"
    >
      <button
        type="button"
        onClick={() => api?.minimize?.()}
        title="Minimize"
        aria-label="Minimize"
        className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#8B8E98] hover:text-white hover:bg-white/[0.08] transition-colors duration-100"
      >
        <svg
          viewBox="0 0 14 14"
          className="w-[14px] h-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <path d="M2.5 7H11.5" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => api?.maximize?.()}
        title="Maximize"
        aria-label="Maximize"
        className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#8B8E98] hover:text-white hover:bg-white/[0.08] transition-colors duration-100"
      >
        <svg
          viewBox="0 0 14 14"
          className="w-[14px] h-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinejoin="round"
        >
          <rect x="2.75" y="2.75" width="8.5" height="8.5" rx="1.25" />
        </svg>
      </button>

      <button
        type="button"
        onClick={() => api?.close?.()}
        title="Close"
        aria-label="Close"
        className="w-7 h-7 rounded-[7px] flex items-center justify-center text-[#8B8E98] hover:bg-[#FF3B4E] hover:text-white transition-colors duration-100"
      >
        <svg
          viewBox="0 0 14 14"
          className="w-[14px] h-[14px]"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        >
          <path d="M3.2 3.2L10.8 10.8M10.8 3.2L3.2 10.8" />
        </svg>
      </button>
    </div>
  )
}

export default function TitleBar({
  activeView,
  onChangeView,
  sidebarOpen = true,
  onToggleSidebar,
  onOpenCommandPalette,
  onLaunchFloatingDock,
  onOpenSettings,
}: TitleBarProps) {
  return (
    <header className="bento-island mx-[10px] mt-[10px] h-[46px] px-3.5 grid grid-cols-[1fr_auto_1fr] items-center gap-3 shrink-0 drag-region select-none relative z-30">
      {/* Left — Clean Studio Accent Dot + Brand Name + Sidebar Toggle */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-[7px] h-[7px] rounded-full brand-accent-dot shrink-0"
            aria-hidden="true"
          />
          <span className="text-[13.5px] font-semibold tracking-tight text-[#F4F4F5] truncate">
            {APP_NAME}
          </span>
        </div>

        {activeView === 'library' && onToggleSidebar && (
          <>
            <div className="h-4 w-px bg-white/[0.08] shrink-0" />
            <button
              type="button"
              onClick={onToggleSidebar}
              title={sidebarOpen ? 'Hide Sidebar' : 'Show Sidebar'}
              className={`no-drag mac-toolbar-btn ${sidebarOpen ? 'is-active' : ''}`}
            >
              <PanelLeft className="w-[15px] h-[15px]" strokeWidth={1.7} />
            </button>
          </>
        )}
      </div>

      {/* Center — Recessed Segmented Workspace Switcher */}
      <div
        role="tablist"
        aria-label="Primary Workspace View"
        className="no-drag apple-segmented h-[30px] inline-flex items-center gap-0.5"
      >
        {(
          [
            { id: 'capture', label: 'Capture' },
            { id: 'library', label: 'Library' },
          ] as Array<{ id: MainWorkspaceView; label: string }>
        ).map((tab) => {
          const active = activeView === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChangeView(tab.id)}
              className={`h-[24px] px-3.5 text-[12.5px] font-medium leading-none flex items-center justify-center gap-1.5 transition-all duration-150 active:scale-[0.97] ${
                active
                  ? 'apple-segmented-active text-[#F4F4F5]'
                  : 'text-[#8E929B] hover:text-[#F4F4F5] rounded-[6px]'
              }`}
            >
              {active && (
                <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
              )}
              <span>{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Right — Monochrome Tools + Flat Windows Window Controls */}
      <div className="flex items-center justify-end gap-1 min-w-0">
        {onLaunchFloatingDock && (
          <button
            type="button"
            onClick={onLaunchFloatingDock}
            className="no-drag mac-toolbar-btn"
            title="Pop Out Floating Capture Bar (Ctrl+Shift+R)"
          >
            <PictureInPicture2 className="w-[15px] h-[15px]" strokeWidth={1.7} />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="no-drag mac-toolbar-btn"
          title="Command Palette (Ctrl+K)"
        >
          <Search className="w-[15px] h-[15px]" strokeWidth={1.7} />
        </button>

        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="no-drag mac-toolbar-btn"
            title="Settings…"
          >
            <Settings className="w-[15px] h-[15px]" strokeWidth={1.7} />
          </button>
        )}

        <div className="h-4 w-px bg-white/[0.08] mx-1 shrink-0" />

        <WindowControls />
      </div>
    </header>
  )
}
