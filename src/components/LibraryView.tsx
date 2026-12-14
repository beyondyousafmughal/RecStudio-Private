import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronsUpDown,
  Download,
  Film,
  Folder,
  FolderPlus,
  Home,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import {
  LibraryFolder,
  ProjectMeta,
  createFolder,
  deleteFolder,
  enqueueThumbnailExtraction,
  formatAutoRecordingTitle,
  loadFolders,
  loadProjectMetaMap,
  removeProjectMetaIds,
  updateProjectMeta,
} from '../utils/libraryStore'

type SidebarSection = 'home' | 'exports' | 'folder'
type DateFilter = 'all' | '7d' | '30d'
type SortKey = 'lastEdited' | 'created' | 'name' | 'duration'

interface LibraryViewProps {
  sidebarOpen?: boolean
  onOpenEditor: (videoPath: string, eventsPath: string) => void
  onRecordNew: () => void
  onOpenSettings: () => void
}

function formatCompactDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00'
  const totalSec = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(totalSec / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  const secs = totalSec % 60
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

function formatShortDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return ''
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  })
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

interface ExportGridCardProps {
  ex: ExportedVideoItem
  cardIndex?: number
  thumb: string | undefined
  onPreview: (ex: ExportedVideoItem) => void
  onOpenFolder: (folder: string) => void
  onDelete: (ex: ExportedVideoItem) => void
  onContextMenu: (e: React.MouseEvent, ex: ExportedVideoItem) => void
}

const ExportGridCard = memo(function ExportGridCard({
  ex,
  cardIndex = 0,
  thumb,
  onPreview,
  onOpenFolder,
  onDelete,
  onContextMenu,
}: ExportGridCardProps) {
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, ex)}
      style={{ animationDelay: `${Math.min(cardIndex, 10) * 24}ms` }}
      className="animate-card-enter group/card rounded-[12px] bg-[#171920] border border-white/[0.06] hover:border-[var(--accent-border)] hover:-translate-y-0.5 p-2 flex flex-col gap-1.5 transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)]"
    >
      <div
        onClick={() => onPreview(ex)}
        className="theme-media-dark aspect-video rounded-[8px] overflow-hidden bg-[#0B0C0F] border border-white/[0.06] relative cursor-pointer transition-colors duration-150"
      >
        {thumb ? (
          <img
            src={thumb}
            alt={ex.name}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover/card:scale-[1.03] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#8E929B]/40">
            <Film className="w-7 h-7" strokeWidth={1.3} />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 group-hover/card:bg-black/25 flex items-center justify-center transition-colors duration-150">
          <div
            className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center opacity-0 scale-90 group-hover/card:opacity-100 group-hover/card:scale-100 transition-all duration-150 shadow-lg"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <Play className="w-3.5 h-3.5 fill-current translate-x-0.5" />
          </div>
        </div>
        <span className="thumb-badge keep-white-text absolute bottom-1.5 right-1.5 bg-[#08090B]/85 border border-white/10 text-[10.5px] font-mono font-medium px-1.5 py-0.5 rounded-[5px] tabular-nums text-[#F4F4F6]">
          {formatBytes(ex.sizeBytes)}
        </span>
      </div>

      <div className="flex items-start justify-between gap-2 px-0.5 pt-0.5">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-[#F4F4F6] truncate leading-tight" title={ex.name}>
            {ex.name}
          </p>
          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono text-[#8B8E98] tabular-nums">
            <span>{formatShortDate(ex.createdAtMs)}</span>
            <span>·</span>
            <span>MP4 Export</span>
          </div>
        </div>
        <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover/card:opacity-100 focus-within:opacity-100 transition-opacity duration-100">
          <button
            type="button"
            onClick={() => onOpenFolder(ex.folder)}
            title="Show in Explorer"
            className="mac-toolbar-btn w-6 h-6"
          >
            <Folder className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(ex)}
            title="Delete Export"
            className="mac-toolbar-btn w-6 h-6 hover:!text-[#FF3B4E]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
})

interface ProjectGridCardProps {
  item: RecordingLibraryItem
  cardIndex?: number
  title: string
  hideDateSubline?: boolean
  thumb: string | undefined
  selectMode: boolean
  isSelected: boolean
  menuOpen: boolean
  moveMenuOpen: boolean
  isRenaming: boolean
  renameDraft: string
  folderName: string | undefined
  folders: LibraryFolder[]
  flipMenuUp?: boolean
  onCardClick: (item: RecordingLibraryItem) => void
  onOpenEditor: (videoPath: string, eventsPath: string) => void
  onToggleMenu: (id: string) => void
  onCloseMenu: () => void
  onToggleMoveMenu: (id: string) => void
  onMoveToFolder: (id: string, folderId: string | null) => void
  onStartRename: (id: string, currentTitle: string) => void
  onRenameDraftChange: (val: string) => void
  onCommitRename: (id: string) => void
  onCancelRename: () => void
  onOpenFolder: (folder: string) => void
  onDeleteOne: (item: RecordingLibraryItem) => void
  onContextMenu: (e: React.MouseEvent, item: RecordingLibraryItem, title: string) => void
}

const ProjectGridCard = memo(function ProjectGridCard({
  item,
  cardIndex = 0,
  title,
  hideDateSubline = false,
  thumb,
  selectMode,
  isSelected,
  menuOpen,
  moveMenuOpen,
  isRenaming,
  renameDraft,
  folderName,
  folders,
  flipMenuUp,
  onCardClick,
  onOpenEditor,
  onToggleMenu,
  onCloseMenu,
  onToggleMoveMenu,
  onMoveToFolder,
  onStartRename,
  onRenameDraftChange,
  onCommitRename,
  onCancelRename,
  onOpenFolder,
  onDeleteOne,
  onContextMenu,
}: ProjectGridCardProps) {
  return (
    <div
      onContextMenu={(e) => onContextMenu(e, item, title)}
      style={{ animationDelay: `${Math.min(cardIndex, 10) * 24}ms` }}
      className={`animate-card-enter group/card rounded-[12px] bg-[#171920] border p-2 flex flex-col gap-1.5 relative transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        isSelected
          ? 'border-[var(--accent)] ring-1 ring-[var(--accent-border)]'
          : 'border-white/[0.06] hover:border-[var(--accent-border)] hover:-translate-y-0.5'
      }`}
    >
      {/* 16:9 Thumbnail Box */}
      <div
        onClick={() => onCardClick(item)}
        className="theme-media-dark aspect-video rounded-[8px] overflow-hidden bg-[#0B0C0F] border border-white/[0.06] relative cursor-pointer"
      >
        {thumb ? (
          <img
            src={thumb}
            alt={title}
            loading="lazy"
            decoding="async"
            className="w-full h-full object-cover group-hover/card:scale-[1.03] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          />
        ) : (
          <div className="w-full h-full bg-[#0B0C0F] flex items-center justify-center text-[#8E929B]/40">
            <Film className="w-7 h-7" strokeWidth={1.3} />
          </div>
        )}

        {!selectMode && (
          <div className="absolute inset-0 bg-black/0 group-hover/card:bg-black/25 flex items-center justify-center transition-colors duration-150 pointer-events-none">
            <div
              className="w-8 h-8 rounded-full border border-white/25 flex items-center justify-center opacity-0 scale-90 group-hover/card:opacity-100 group-hover/card:scale-100 transition-all duration-150 shadow-lg"
              style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
            >
              <Play className="w-3.5 h-3.5 fill-current translate-x-0.5" />
            </div>
          </div>
        )}

        {/* Multi-select checkbox */}
        {selectMode && (
          <div
            className={`absolute top-2 left-2 w-4 h-4 rounded-[5px] border flex items-center justify-center transition-colors ${
              isSelected
                ? 'bg-[var(--accent)] border-[var(--accent)]'
                : 'bg-black/70 border-white/35 text-transparent'
            }`}
            style={isSelected ? { color: 'var(--accent-fg)' } : undefined}
          >
            <Check className="w-3 h-3" strokeWidth={2.75} />
          </div>
        )}

        {/* Duration Pill */}
        <span className="thumb-badge keep-white-text absolute bottom-1.5 right-1.5 bg-[#08090B]/85 border border-white/10 text-[10.5px] font-mono font-medium px-1.5 py-0.5 rounded-[5px] tabular-nums text-[#F4F4F6]">
          {formatCompactDuration(item.durationMs)}
        </span>
      </div>

      {/* Card Footer */}
      <div className="flex items-start justify-between gap-2 px-0.5 pt-0.5">
        <div className="min-w-0 flex-1">
          {isRenaming ? (
            <input
              autoFocus
              type="text"
              value={renameDraft}
              maxLength={48}
              onChange={(e) => onRenameDraftChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  ;(e.currentTarget as HTMLInputElement).dataset.handled = '1'
                  onCommitRename(item.id)
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  ;(e.currentTarget as HTMLInputElement).dataset.handled = '1'
                  onCancelRename()
                }
              }}
              onBlur={(e) => {
                if ((e.currentTarget as HTMLInputElement).dataset.handled === '1') return
                onCommitRename(item.id)
              }}
              className="mac-input w-full px-2 text-[13px] font-medium"
            />
          ) : (
            <p
              onClick={() => onOpenEditor(item.videoPath, item.eventsPath)}
              className="text-[13px] font-medium text-[#F4F4F5] truncate leading-tight cursor-pointer hover:text-white"
              title={title}
            >
              {title}
            </p>
          )}

          {(() => {
            const metaParts: Array<{ key: string; label: string; emphasis?: boolean; truncate?: boolean }> = []
            if (!hideDateSubline) {
              const d = formatShortDate(item.createdAtMs)
              if (d) metaParts.push({ key: 'date', label: d })
            } else if (item.sizeBytes > 0 && !folderName) {
              metaParts.push({ key: 'size', label: formatBytes(item.sizeBytes) })
            }
            if (folderName) {
              metaParts.push({ key: 'folder', label: folderName, truncate: true })
            }
            if (item.hasWebcam) {
              metaParts.push({ key: 'cam', label: 'Cam', emphasis: true })
            }
            if (metaParts.length === 0) return null
            return (
              <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-mono text-[#8E929B] tabular-nums flex-wrap">
                {metaParts.map((part, i) => (
                  <span key={part.key} className="inline-flex items-center gap-1.5 min-w-0">
                    {i > 0 && <span>·</span>}
                    <span
                      className={
                        part.emphasis
                          ? 'text-[#D4D4D8] font-medium'
                          : part.truncate
                          ? 'truncate max-w-[96px]'
                          : undefined
                      }
                    >
                      {part.label}
                    </span>
                  </span>
                ))}
              </div>
            )
          })()}
        </div>

        {/* ... Context Menu Trigger */}
        <div
          className={`relative shrink-0 transition-opacity duration-100 ${
            menuOpen ? 'opacity-100' : 'opacity-0 group-hover/card:opacity-100 focus-within:opacity-100'
          }`}
          data-card-menu="true"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onToggleMenu(item.id)
            }}
            className="mac-toolbar-btn w-6 h-6"
            title="Project actions"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>

          {menuOpen && (
            <div
              className={`mac-menu animate-popover-enter absolute right-0 w-44 z-40 ${
                flipMenuUp ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
              }`}
            >
              <button
                onClick={() => {
                  onCloseMenu()
                  onOpenEditor(item.videoPath, item.eventsPath)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Open in Editor</span>
                </span>
              </button>

              <button
                onClick={() => onStartRename(item.id, title)}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Pencil className="w-3.5 h-3.5 text-[#98989D]" />
                  <span>Rename</span>
                </span>
              </button>

              <div className="relative" data-bulk-move="true">
                <button
                  onClick={() => onToggleMoveMenu(item.id)}
                  className="mac-menu-item"
                >
                  <span className="flex items-center gap-2">
                    <Folder className="w-3.5 h-3.5 text-[#98989D]" />
                    <span>Move to Folder</span>
                  </span>
                  <ChevronDown className="w-3 h-3 text-[#98989D] -rotate-90" />
                </button>

                {moveMenuOpen && (
                  <div className="mt-1 ml-2 pl-2 border-l border-white/10 space-y-0.5 max-h-32 overflow-y-auto">
                    <button
                      onClick={() => onMoveToFolder(item.id, null)}
                      className="mac-menu-item text-[12px]"
                    >
                      None (All)
                    </button>
                    {folders.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => onMoveToFolder(item.id, f.id)}
                        className="mac-menu-item text-[12px] truncate"
                      >
                        <span className="truncate">{f.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                onClick={() => {
                  onCloseMenu()
                  onOpenFolder(item.folder)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <FolderPlus className="w-3.5 h-3.5 text-[#98989D]" />
                  <span>Show in Explorer</span>
                </span>
              </button>

              <div className="my-1 border-t border-white/[0.08]" />

              <button
                onClick={() => onDeleteOne(item)}
                className="mac-menu-item mac-menu-item-danger"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
})

export default function LibraryView({
  sidebarOpen = true,
  onOpenEditor,
  onRecordNew,
  onOpenSettings,
}: LibraryViewProps) {
  const [section, setSection] = useState<SidebarSection>('home')
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null)

  const [projects, setProjects] = useState<RecordingLibraryItem[]>([])
  const [exportsList, setExportsList] = useState<ExportedVideoItem[]>([])
  const [loading, setLoading] = useState(true)

  const [folders, setFolders] = useState<LibraryFolder[]>(() => loadFolders())
  const [metaMap, setMetaMap] = useState<Record<string, ProjectMeta>>(() => loadProjectMetaMap())

  const [creatingFolder, setCreatingFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const newFolderInputRef = useRef<HTMLInputElement | null>(null)

  // Search, Filter, Sort, Select, Cleanup
  const [searchQuery, setSearchQuery] = useState('')
  const [dateFilter, setDateFilter] = useState<DateFilter>('all')
  const [sortKey, setSortKey] = useState<SortKey>('lastEdited')
  const [sortAsc, setSortAsc] = useState(false)
  const [sortMenuOpen, setSortMenuOpen] = useState(false)

  const [selectMode, setSelectMode] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkMoveOpen, setBulkMoveOpen] = useState(false)

  const [cleanupModalOpen, setCleanupModalOpen] = useState(false)
  const [cleaningUp, setCleaningUp] = useState(false)
  const [exportsFolderPath, setExportsFolderPath] = useState('recordings/exports/')

  // Card context menu, inline rename, cached thumbnail map, export preview
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [moveMenuCardId, setMoveMenuCardId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [thumbMap, setThumbMap] = useState<Record<string, string>>({})
  const [previewExport, setPreviewExport] = useState<ExportedVideoItem | null>(null)
  const [contextMenu, setContextMenu] = useState<
    | { kind: 'project'; item: RecordingLibraryItem; title: string; x: number; y: number }
    | { kind: 'export'; ex: ExportedVideoItem; x: number; y: number }
    | null
  >(null)
  const contextMenuRef = useRef<HTMLDivElement | null>(null)
  const previewVideoRef = useRef<HTMLVideoElement | null>(null)
  const isMountedRef = useRef(true)
  const attemptedThumbsRef = useRef<Set<string>>(new Set())
  const newFolderHandledRef = useRef(false)

  const closePreviewExport = useCallback(() => {
    const el = previewVideoRef.current
    if (el) {
      try {
        el.pause()
        el.removeAttribute('src')
        el.load()
      } catch {
        // ignore
      }
    }
    setPreviewExport(null)
  }, [])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      const el = previewVideoRef.current
      if (el) {
        try {
          el.pause()
          el.removeAttribute('src')
          el.load()
        } catch {
          // ignore
        }
      }
    }
  }, [])

  const refreshLibrary = useCallback(async () => {
    setLoading(true)
    try {
      const [recs, exps] = await Promise.all([
        window.electronAPI?.listRecordings?.() ?? Promise.resolve([]),
        window.electronAPI?.listExports?.() ?? Promise.resolve([]),
      ])
      setProjects(Array.isArray(recs) ? recs : [])
      setExportsList(Array.isArray(exps) ? exps : [])
    } catch (err) {
      console.warn('[Library] Refresh failed:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    refreshLibrary()
    window.electronAPI
      ?.getAppStorageInfo?.()
      .then((info) => {
        if (isMountedRef.current && info?.projectsDir) {
          setExportsFolderPath(info.projectsDir)
        }
      })
      .catch(() => {})
  }, [refreshLibrary])

  // Refresh automatically whenever user navigates back to Library
  useEffect(() => {
    if (!window.electronAPI?.onStudioNavigate) return
    return window.electronAPI.onStudioNavigate((payload) => {
      if (payload.view === 'library') {
        refreshLibrary()
      }
    })
  }, [refreshLibrary])

  // Queue background thumbnail extraction for any project or export without a cached JPEG thumbnail
  useEffect(() => {
    for (const p of projects) {
      if (!p.thumbnailUrl && !attemptedThumbsRef.current.has(p.id) && p.videoUrl) {
        attemptedThumbsRef.current.add(p.id)
        enqueueThumbnailExtraction(p.id, p.videoUrl, p.durationMs, (id, url) => {
          if (!isMountedRef.current) return
          setThumbMap((prev) => (prev[id] ? prev : { ...prev, [id]: url }))
        })
      }
    }
    for (const ex of exportsList) {
      if (!ex.thumbnailUrl && !attemptedThumbsRef.current.has(ex.id) && ex.videoUrl) {
        attemptedThumbsRef.current.add(ex.id)
        enqueueThumbnailExtraction(ex.id, ex.videoUrl, 2000, (id, url) => {
          if (!isMountedRef.current) return
          setThumbMap((prev) => (prev[id] ? prev : { ...prev, [id]: url }))
        })
      }
    }
  }, [projects, exportsList])

  // Close menus on outside click & Escape key
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-card-menu="true"]')) {
        setOpenMenuId(null)
        setMoveMenuCardId(null)
      }
      if (!target?.closest('[data-sort-menu="true"]')) {
        setSortMenuOpen(false)
      }
      if (!target?.closest('[data-bulk-move="true"]')) {
        setBulkMoveOpen(false)
      }
      if (contextMenuRef.current && !contextMenuRef.current.contains(e.target as Node)) {
        setContextMenu(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpenMenuId(null)
      setMoveMenuCardId(null)
      setSortMenuOpen(false)
      setBulkMoveOpen(false)
      setCleanupModalOpen(false)
      setContextMenu(null)
      closePreviewExport()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [closePreviewExport])

  // Assign clean human-readable dates to auto-generated rec_YYYY-MM-DD_HH-MM-SS clips while preserving renamed titles
  const friendlyTitles = useMemo(() => {
    const byAge = [...projects].sort((a, b) => a.createdAtMs - b.createdAtMs)
    const map: Record<string, string> = {}
    byAge.forEach((p, idx) => {
      const savedTitle = metaMap[p.id]?.title?.trim()
      if (savedTitle) {
        map[p.id] = savedTitle
      } else {
        const rawTitle = (p.displayTitle || p.name || '').trim()
        const formatted = formatAutoRecordingTitle(rawTitle) || formatAutoRecordingTitle(p.name)
        map[p.id] = formatted ?? (rawTitle || `Untitled Project ${idx + 1}`)
      }
    })
    return map
  }, [projects, metaMap])

  const filteredProjects = useMemo(() => {
    const now = Date.now()
    const q = searchQuery.trim().toLowerCase()

    const list = projects.filter((p) => {
      if (section === 'folder' && activeFolderId) {
        if ((metaMap[p.id]?.folderId ?? null) !== activeFolderId) return false
      }
      if (dateFilter === '7d' && now - p.createdAtMs > 7 * 86400_000) return false
      if (dateFilter === '30d' && now - p.createdAtMs > 30 * 86400_000) return false

      if (q) {
        const title = (friendlyTitles[p.id] ?? p.name).toLowerCase()
        if (!title.includes(q) && !p.name.toLowerCase().includes(q)) return false
      }
      return true
    })

    list.sort((a, b) => {
      let cmp = 0
      if (sortKey === 'lastEdited') {
        const aEdit = Math.max(a.lastEditedMs || a.createdAtMs, metaMap[a.id]?.updatedAtMs ?? 0)
        const bEdit = Math.max(b.lastEditedMs || b.createdAtMs, metaMap[b.id]?.updatedAtMs ?? 0)
        cmp = bEdit - aEdit
      } else if (sortKey === 'created') {
        cmp = b.createdAtMs - a.createdAtMs
      } else if (sortKey === 'duration') {
        cmp = b.durationMs - a.durationMs
      } else {
        cmp = (friendlyTitles[a.id] ?? a.name).localeCompare(friendlyTitles[b.id] ?? b.name)
      }
      return sortAsc ? -cmp : cmp
    })

    return list
  }, [
    projects,
    section,
    activeFolderId,
    metaMap,
    dateFilter,
    searchQuery,
    friendlyTitles,
    sortKey,
    sortAsc,
  ])

  const filteredExports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const list = exportsList.filter((ex) => {
      if (!q) return true
      return ex.name.toLowerCase().includes(q)
    })
    list.sort((a, b) => {
      let cmp = 0
      if (sortKey === 'name') {
        cmp = a.name.localeCompare(b.name)
      } else {
        cmp = b.createdAtMs - a.createdAtMs
      }
      return sortAsc ? -cmp : cmp
    })
    return list
  }, [exportsList, searchQuery, sortKey, sortAsc])

  // Tiny / short <5s test recordings for 1-click Clean up
  const tinyRecordings = useMemo(
    () =>
      projects.filter(
        (p) => (p.durationMs > 0 && p.durationMs < 5000) || p.sizeBytes < 120 * 1024
      ),
    [projects]
  )

  const handleImportVideo = async () => {
    try {
      const res = await window.electronAPI.importVideo()
      if (!res.ok) return
      await refreshLibrary()
      onOpenEditor(res.videoPath, res.eventsPath)
    } catch (err) {
      console.error('[Library] Import failed:', err)
    }
  }

  const handleCreateFolderSubmit = () => {
    if (newFolderName.trim()) {
      setFolders(createFolder(newFolderName))
    }
    setNewFolderName('')
    setCreatingFolder(false)
  }

  const handleCommitRename = useCallback(
    (id: string) => {
      const trimmed = renameDraft.trim()
      if (trimmed) {
        setMetaMap(updateProjectMeta(id, { title: trimmed }))
      }
      setRenamingId(null)
      setRenameDraft('')
    },
    [renameDraft]
  )

  const handleDeleteOne = useCallback(
    async (item: RecordingLibraryItem) => {
      setOpenMenuId(null)
      try {
        const res = await window.electronAPI.deleteRecording(
          item.videoPath,
          item.eventsPath,
          item.camPath
        )
        if (res && res.ok === false) {
          console.warn('[Library] Failed to delete recording:', item.videoPath)
          return
        }
        setMetaMap(removeProjectMetaIds([item.id]))
        await refreshLibrary()
      } catch (err) {
        console.warn('[Library] Delete recording failed:', err)
      }
    },
    [refreshLibrary]
  )

  const handleOpenFolder = useCallback((folder: string) => {
    window.electronAPI.openFolder(folder)
  }, [])

  const handleProjectCardClick = useCallback(
    (item: RecordingLibraryItem) => {
      if (selectMode) {
        setSelectedIds((prev) => {
          const next = new Set(prev)
          if (next.has(item.id)) next.delete(item.id)
          else next.add(item.id)
          return next
        })
        return
      }
      onOpenEditor(item.videoPath, item.eventsPath)
    },
    [selectMode, onOpenEditor]
  )

  const handleToggleCardMenu = useCallback((id: string) => {
    setMoveMenuCardId(null)
    setOpenMenuId((prev) => (prev === id ? null : id))
  }, [])

  const handleCloseCardMenu = useCallback(() => {
    setOpenMenuId(null)
  }, [])

  const handleToggleMoveMenu = useCallback((id: string) => {
    setMoveMenuCardId((prev) => (prev === id ? null : id))
  }, [])

  const handleMoveToFolder = useCallback((id: string, folderId: string | null) => {
    setMetaMap(updateProjectMeta(id, { folderId }))
    setOpenMenuId(null)
    setMoveMenuCardId(null)
  }, [])

  const handleStartRename = useCallback((id: string, currentTitle: string) => {
    setOpenMenuId(null)
    setRenamingId(id)
    setRenameDraft(currentTitle)
  }, [])

  const handleCancelRename = useCallback(() => {
    setRenamingId(null)
    setRenameDraft('')
  }, [])

  const handleBulkDelete = async () => {
    const targets = filteredProjects.filter((p) => selectedIds.has(p.id))
    if (targets.length === 0) return
    if (
      !window.confirm(
        `Delete ${targets.length} selected recording${targets.length === 1 ? '' : 's'} permanently?`
      )
    ) {
      return
    }
    const deletedIds: string[] = []
    for (const item of targets) {
      try {
        const res = await window.electronAPI.deleteRecording(
          item.videoPath,
          item.eventsPath,
          item.camPath
        )
        if (!res || res.ok !== false) {
          deletedIds.push(item.id)
        }
      } catch (err) {
        console.warn('[Library] Bulk delete failed for item:', item.videoPath, err)
      }
    }
    if (deletedIds.length > 0) {
      setMetaMap(removeProjectMetaIds(deletedIds))
    }
    setSelectedIds(new Set())
    setSelectMode(false)
    await refreshLibrary()
  }

  const handleBulkMoveToFolder = (folderId: string | null) => {
    let updated = metaMap
    for (const id of selectedIds) {
      updated = updateProjectMeta(id, { folderId })
    }
    setMetaMap({ ...updated })
    setBulkMoveOpen(false)
    setSelectedIds(new Set())
    setSelectMode(false)
  }

  const handleConfirmCleanup = async () => {
    setCleaningUp(true)
    try {
      const deletedIds: string[] = []
      for (const item of tinyRecordings) {
        try {
          const res = await window.electronAPI.deleteRecording(
            item.videoPath,
            item.eventsPath,
            item.camPath
          )
          if (!res || res.ok !== false) deletedIds.push(item.id)
        } catch (err) {
          console.warn('[Library] Cleanup delete failed for item:', item.videoPath, err)
        }
      }
      if (deletedIds.length > 0) {
        setMetaMap(removeProjectMetaIds(deletedIds))
      }
      await refreshLibrary()
    } finally {
      setCleaningUp(false)
      setCleanupModalOpen(false)
    }
  }

  const previewExportId = previewExport?.id ?? null
  const handleDeleteExport = useCallback(
    async (item: ExportedVideoItem) => {
      try {
        const res = await window.electronAPI.deleteRecording(item.filePath)
        if (res && res.ok === false) {
          console.warn('[Library] Failed to delete export:', item.filePath)
          return
        }
        if (previewExportId === item.id) closePreviewExport()
        await refreshLibrary()
      } catch (err) {
        console.warn('[Library] Delete export failed:', err)
      }
    },
    [previewExportId, closePreviewExport, refreshLibrary]
  )

  const handleProjectContextMenu = useCallback(
    (e: React.MouseEvent, item: RecordingLibraryItem, title: string) => {
      e.preventDefault()
      e.stopPropagation()
      setOpenMenuId(null)
      setMoveMenuCardId(null)
      const x = Math.max(8, Math.min(e.clientX, window.innerWidth - 208))
      const y = Math.max(8, Math.min(e.clientY, window.innerHeight - 220))
      setContextMenu({ kind: 'project', item, title, x, y })
    },
    []
  )

  const handleExportContextMenu = useCallback((e: React.MouseEvent, ex: ExportedVideoItem) => {
    e.preventDefault()
    e.stopPropagation()
    setOpenMenuId(null)
    const x = Math.max(8, Math.min(e.clientX, window.innerWidth - 200))
    const y = Math.max(8, Math.min(e.clientY, window.innerHeight - 160))
    setContextMenu({ kind: 'export', ex, x, y })
  }, [])

  const activeFolderObj = folders.find((f) => f.id === activeFolderId) ?? null
  const sectionHeading =
    section === 'exports'
      ? 'Exports'
      : section === 'folder' && activeFolderObj
      ? activeFolderObj.name
      : 'All Recordings'

  const sortLabelMap: Record<SortKey, string> = {
    lastEdited: 'Last Edited',
    created: 'Date Created',
    name: 'Name',
    duration: 'Duration',
  }

  return (
    <div className="flex-1 flex min-h-0 p-[10px] gap-[10px] bg-transparent text-[#F4F4F6] select-none">
      {/* ── Detached Floating Bento Left Sidebar Island (216px) ─────────────────── */}
      {sidebarOpen && (
      <aside className="bento-island mac-sidebar w-[216px] rounded-[14px] shrink-0 flex flex-col px-2.5 pb-3 pt-3">
        <button
          type="button"
          onClick={onRecordNew}
          className="btn-studio-primary w-full h-[32px] text-[13px] mb-3.5"
        >
          <Video className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
          <span>New Recording</span>
        </button>

        <div className="px-2 pb-1 text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8E929B]">
          Library
        </div>

        <nav className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSection('home')
              setActiveFolderId(null)
              setSelectedIds(new Set())
              setSelectMode(false)
              setBulkMoveOpen(false)
            }}
            className={`relative w-full h-[30px] px-2.5 rounded-[8px] text-[13px] font-medium flex items-center gap-2 transition-all duration-150 active:scale-[0.98] ${
              section === 'home'
                ? 'mac-sidebar-active bg-[var(--accent-soft)] text-white'
                : 'text-[#8E929B] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {section === 'home' && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)]" />
            )}
            <Home
              className={`w-3.5 h-3.5 shrink-0 ${section === 'home' ? 'text-[var(--accent-light)]' : 'text-[#8E929B]'}`}
              strokeWidth={1.75}
            />
            <span>All Recordings</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('exports')
              setActiveFolderId(null)
              setSelectMode(false)
              setSelectedIds(new Set())
            }}
            className={`relative w-full h-[30px] px-2.5 rounded-[8px] text-[13px] font-medium flex items-center justify-between transition-all duration-150 active:scale-[0.98] ${
              section === 'exports'
                ? 'mac-sidebar-active bg-[var(--accent-soft)] text-white'
                : 'text-[#8E929B] hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {section === 'exports' && (
              <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)]" />
            )}
            <span className="flex items-center gap-2">
              <Film
                className={`w-3.5 h-3.5 shrink-0 ${section === 'exports' ? 'text-[var(--accent-light)]' : 'text-[#8E929B]'}`}
                strokeWidth={1.75}
              />
              <span>Exports</span>
            </span>
            {exportsList.length > 0 && (
              <span className="text-[11px] font-mono tabular-nums text-[#8E929B]">
                {exportsList.length}
              </span>
            )}
          </button>
        </nav>

        {/* Folders Section */}
        <div className="mt-4 flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between px-2 mb-1">
            <span className="text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#8B8E98]">
              Folders
            </span>
            <button
              onClick={() => {
                newFolderHandledRef.current = false
                setCreatingFolder(true)
                setTimeout(() => newFolderInputRef.current?.focus(), 20)
              }}
              title="New Folder"
              className="mac-toolbar-btn w-5 h-5"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>

          {creatingFolder && (
            <div className="px-1 mb-1">
              <input
                ref={newFolderInputRef}
                type="text"
                value={newFolderName}
                maxLength={28}
                placeholder="Folder name…"
                onChange={(e) => setNewFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    newFolderHandledRef.current = true
                    handleCreateFolderSubmit()
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    newFolderHandledRef.current = true
                    setCreatingFolder(false)
                    setNewFolderName('')
                  }
                }}
                onBlur={() => {
                  if (newFolderHandledRef.current) return
                  handleCreateFolderSubmit()
                }}
                className="mac-input w-full px-2 text-[12.5px]"
              />
            </div>
          )}

          <div className="space-y-0.5 overflow-y-auto pr-0.5 flex-1">
            {folders.length === 0 && !creatingFolder ? (
              <p className="px-2 py-1 text-[11px] text-[#8B8E98]/65">No folders yet</p>
            ) : (
              folders.map((f) => {
                const active = section === 'folder' && activeFolderId === f.id
                return (
                  <div
                    key={f.id}
                    className={`relative group flex items-center justify-between rounded-[8px] px-2.5 h-[30px] transition-all duration-150 ${
                      active
                        ? 'mac-sidebar-active bg-[var(--accent-soft)] text-white'
                        : 'text-[#8B8E98] hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    {active && (
                      <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-full bg-[var(--accent)]" />
                    )}
                    <button
                      onClick={() => {
                        setSection('folder')
                        setActiveFolderId(f.id)
                        setSelectedIds(new Set())
                        setSelectMode(false)
                        setBulkMoveOpen(false)
                      }}
                      className="flex-1 flex items-center gap-2 min-w-0 text-left text-[13px] font-medium"
                    >
                      <Folder
                        className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[var(--accent-light)]' : 'text-[#8E929B]'}`}
                        strokeWidth={1.75}
                      />
                      <span className="truncate">{f.name}</span>
                    </button>
                    <button
                      onClick={() => {
                        const next = deleteFolder(f.id)
                        setFolders(next)
                        setMetaMap(loadProjectMetaMap())
                        if (activeFolderId === f.id) {
                          setSection('home')
                          setActiveFolderId(null)
                        }
                      }}
                      title="Delete folder (keeps videos)"
                      className="opacity-0 group-hover:opacity-100 p-0.5 text-[#8B8E98] hover:text-[#FF3B4E] transition-opacity"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )
              })
            )}
          </div>
        </div>

        {/* Bottom Pinned Settings */}
        <div className="pt-2 border-t border-white/[0.07]">
          <button
            onClick={onOpenSettings}
            className="w-full h-[30px] px-2.5 rounded-[8px] text-[13px] font-medium text-[#8B8E98] hover:text-white hover:bg-white/[0.05] flex items-center gap-2 transition-colors"
          >
            <Settings className="w-3.5 h-3.5 shrink-0 text-[#8B8E98]" strokeWidth={1.75} />
            <span>Settings…</span>
          </button>
        </div>
      </aside>
      )}

      {/* ── Detached Floating Bento Main Gallery Island ─────────────────────────── */}
      <main
        onScroll={() => setContextMenu(null)}
        className="bento-island rounded-[14px] flex-1 min-w-0 flex flex-col overflow-hidden relative"
      >
        {/* Calm Library Header & Consolidated Action Strip */}
        <div className="px-5 py-3 border-b border-white/[0.07] flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="text-[14.5px] font-semibold text-[#F4F4F5] tracking-tight truncate">
              {sectionHeading}
            </h1>
            <span className="text-[12px] font-mono text-[#8E929B] tabular-nums shrink-0">
              ({section === 'exports' ? filteredExports.length : filteredProjects.length})
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {/* Compact Search */}
            <div className="mac-input w-48 flex items-center px-2.5 gap-1.5">
              <Search className="w-3.5 h-3.5 text-[#8E929B] shrink-0" strokeWidth={1.7} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={section === 'exports' ? 'Search exports' : 'Search recordings'}
                className="flex-1 min-w-0 bg-transparent text-[12.5px] text-[#F4F4F5] placeholder-[#8E929B]/70 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-[#8E929B] hover:text-white"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={handleImportVideo}
              className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
            >
              <Download className="w-3 h-3 rotate-180 text-[#8E929B]" strokeWidth={1.7} />
              <span>Import</span>
            </button>

            {/* Consolidated Filter, Sort & Clean Up Popover */}
            <div className="relative" data-sort-menu="true">
              <button
                type="button"
                onClick={() => setSortMenuOpen((v) => !v)}
                className={`mac-popup-btn text-[12px] ${
                  sortMenuOpen ? '!bg-white/[0.12] !border-white/25' : ''
                }`}
              >
                <SlidersHorizontal className="w-3 h-3 text-[#8E929B]" strokeWidth={1.7} />
                <span>Filter &amp; Sort</span>
                {section !== 'exports' && dateFilter !== 'all' && (
                  <span className="text-[10.5px] font-mono text-[#D4D4D8]">· {dateFilter}</span>
                )}
                <ChevronsUpDown className="w-3 h-3 text-[#8E929B]" />
              </button>

              {sortMenuOpen && (
                <div className="mac-menu animate-popover-enter absolute right-0 top-full mt-1.5 w-56 z-30 p-1.5 space-y-1.5">
                  {section !== 'exports' && (
                    <>
                      <div className="px-1.5 pt-0.5 text-[10px] font-mono uppercase tracking-[0.06em] text-[#8E929B]">
                        Date Range
                      </div>
                      <div className="apple-segmented grid grid-cols-3 gap-0.5">
                        {(
                          [
                            { id: 'all', label: 'All' },
                            { id: '7d', label: '7d' },
                            { id: '30d', label: '30d' },
                          ] as Array<{ id: DateFilter; label: string }>
                        ).map((f) => (
                          <button
                            type="button"
                            key={f.id}
                            onClick={() => setDateFilter(f.id)}
                            className={`h-[22px] text-[11.5px] font-medium ${
                              dateFilter === f.id
                                ? 'apple-segmented-active'
                                : 'text-[#8E929B] hover:text-white rounded-[6px]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <div className="border-t border-white/[0.07]" />
                    </>
                  )}

                  <div className="flex items-center justify-between px-1.5">
                    <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#8E929B]">
                      Sort By
                    </span>
                    <button
                      type="button"
                      onClick={() => setSortAsc((v) => !v)}
                      className="inline-flex items-center gap-1 text-[10.5px] text-[#D4D4D8] hover:text-white px-1.5 py-0.5 rounded bg-white/[0.06]"
                    >
                      {sortAsc ? <ArrowUp className="w-2.5 h-2.5" /> : <ArrowDown className="w-2.5 h-2.5" />}
                      <span>{sortAsc ? 'Asc' : 'Desc'}</span>
                    </button>
                  </div>

                  <div className="space-y-0.5">
                    {(section === 'exports'
                      ? (['created', 'name'] as SortKey[])
                      : (['lastEdited', 'created', 'name', 'duration'] as SortKey[])
                    ).map((k) => (
                      <button
                        type="button"
                        key={k}
                        onClick={() => {
                          setSortKey(k)
                          setSortMenuOpen(false)
                        }}
                        className="mac-menu-item"
                      >
                        <span>{sortLabelMap[k]}</span>
                        {sortKey === k && <Check className="w-3.5 h-3.5 text-[var(--accent-light)]" />}
                      </button>
                    ))}
                  </div>

                  {section !== 'exports' && (
                    <>
                      <div className="border-t border-white/[0.07]" />
                      <button
                        type="button"
                        onClick={() => {
                          setSortMenuOpen(false)
                          setCleanupModalOpen(true)
                        }}
                        className="mac-menu-item"
                        title="Find and remove short (<5s) test recordings"
                      >
                        <span className="flex items-center gap-2">
                          <Sparkles className="w-3.5 h-3.5 text-[#8E929B]" strokeWidth={1.7} />
                          <span>Clean Up Short Clips</span>
                        </span>
                        {tinyRecordings.length > 0 && (
                          <span className="text-[10px] font-mono tabular-nums px-1.5 rounded-[4px] bg-white/10 text-[#F4F4F5]">
                            {tinyRecordings.length}
                          </span>
                        )}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {section !== 'exports' && (
              <button
                type="button"
                onClick={() => {
                  setSelectMode((v) => !v)
                  setSelectedIds(new Set())
                  setBulkMoveOpen(false)
                }}
                className={`h-[28px] px-2.5 rounded-[8px] text-[12px] font-medium border transition-colors ${
                  selectMode
                    ? 'keep-ink-text bg-white border-white text-[#090A0C] font-semibold'
                    : 'btn-studio-secondary'
                }`}
              >
                {selectMode ? 'Done' : 'Select'}
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Gallery Area */}
        <div className="flex-1 overflow-y-auto p-5">
          {section === 'exports' && (
            <div className="text-[11.5px] text-[#8B8E98] truncate mb-3.5">
              Saved in <span className="font-mono text-[#F4F4F6]/75">{exportsFolderPath}</span>
            </div>
          )}

          {section === 'exports' ? (
            filteredExports.length === 0 ? (
              <div className="rounded-[12px] border border-dashed border-white/[0.10] py-16 text-center">
                <p className="text-[13px] font-medium text-[#F4F4F6]/75">No exported MP4 videos yet</p>
                <p className="text-[11.5px] text-[#8B8E98] mt-1">
                  Open any project in the Editor and click Export to render MP4s.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-6">
                {filteredExports.map((ex, idx) => (
                  <ExportGridCard
                    key={ex.id}
                    cardIndex={idx}
                    ex={ex}
                    thumb={thumbMap[ex.id] ?? ex.thumbnailUrl}
                    onPreview={setPreviewExport}
                    onOpenFolder={handleOpenFolder}
                    onDelete={handleDeleteExport}
                    onContextMenu={handleExportContextMenu}
                  />
                ))}
              </div>
            )
          ) : loading && projects.length === 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="rounded-[12px] bg-[#15171B] border border-white/[0.06] p-2 space-y-2 animate-pulse">
                  <div className="aspect-video rounded-[8px] bg-[#181A1F]" />
                  <div className="h-3 w-36 bg-[#181A1F] rounded" />
                  <div className="h-2.5 w-24 bg-[#181A1F] rounded" />
                </div>
              ))}
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-[12px] border border-dashed border-white/[0.10] py-16 text-center">
              <p className="text-[13px] text-[#F4F4F6]/80 font-medium">
                {searchQuery ? 'No projects match your search' : 'No recordings here yet'}
              </p>
              <p className="text-[11.5px] text-[#8B8E98] mt-1">
                Switch to <span className="text-white font-medium">Capture</span> or{' '}
                <span className="text-[#F4F4F5]">Import</span> an existing video to begin.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pb-16">
              {filteredProjects.map((item, idx) => {
                const title = friendlyTitles[item.id] ?? item.name
                const isAutoFormatted =
                  !metaMap[item.id]?.title?.trim() &&
                  Boolean(
                    formatAutoRecordingTitle((item.displayTitle || item.name || '').trim()) ||
                      formatAutoRecordingTitle(item.name)
                  )
                const thumb = thumbMap[item.id] ?? item.thumbnailUrl
                const isSelected = selectedIds.has(item.id)
                const menuOpen = openMenuId === item.id
                const folderObj = folders.find((f) => f.id === metaMap[item.id]?.folderId)

                return (
                  <ProjectGridCard
                    key={item.id}
                    cardIndex={idx}
                    item={item}
                    title={title}
                    hideDateSubline={isAutoFormatted}
                    thumb={thumb}
                    selectMode={selectMode}
                    isSelected={isSelected}
                    menuOpen={menuOpen}
                    moveMenuOpen={moveMenuCardId === item.id}
                    isRenaming={renamingId === item.id}
                    renameDraft={renamingId === item.id ? renameDraft : ''}
                    folderName={folderObj?.name}
                    folders={folders}
                    flipMenuUp={filteredProjects.length > 3 && idx >= filteredProjects.length - 3}
                    onCardClick={handleProjectCardClick}
                    onOpenEditor={onOpenEditor}
                    onToggleMenu={handleToggleCardMenu}
                    onCloseMenu={handleCloseCardMenu}
                    onToggleMoveMenu={handleToggleMoveMenu}
                    onMoveToFolder={handleMoveToFolder}
                    onStartRename={handleStartRename}
                    onRenameDraftChange={setRenameDraft}
                    onCommitRename={handleCommitRename}
                    onCancelRename={handleCancelRename}
                    onOpenFolder={handleOpenFolder}
                    onDeleteOne={handleDeleteOne}
                    onContextMenu={handleProjectContextMenu}
                  />
                )
              })}
            </div>
          )}
        </div>

        {/* ── Floating Multi-Select Bulk Action Bar ──────────────────────────── */}
        {selectMode && selectedIds.size > 0 && (
          <div className="sticky bottom-4 mx-auto w-fit px-3 py-1.5 rounded-[12px] bento-island glass-elevated flex items-center gap-2 z-30">
            <span className="text-[12px] font-mono font-semibold text-white tabular-nums px-1">
              {selectedIds.size} selected
            </span>

            <div className="relative" data-bulk-move="true">
              <button
                onClick={() => setBulkMoveOpen((v) => !v)}
                className="btn-studio-secondary h-[28px] px-2.5 text-[12px]"
              >
                <Folder className="w-3.5 h-3.5" />
                <span>Move to Folder</span>
              </button>
              {bulkMoveOpen && (
                <div className="mac-menu absolute bottom-full mb-2 left-0 w-44">
                  <button
                    onClick={() => handleBulkMoveToFolder(null)}
                    className="mac-menu-item"
                  >
                    None (All)
                  </button>
                  {folders.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => handleBulkMoveToFolder(f.id)}
                      className="mac-menu-item truncate"
                    >
                      <span className="truncate">{f.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={handleBulkDelete}
              className="keep-white-text h-[28px] px-2.5 rounded-[8px] bg-[#FF3B4E] hover:brightness-110 text-white text-[12px] font-medium flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        )}
      </main>

      {/* Native Right-Click Context Menu */}
      {contextMenu && (
        <div
          ref={contextMenuRef}
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
          onContextMenu={(e) => e.preventDefault()}
          className="mac-menu animate-popover-enter fixed z-50 min-w-[184px]"
        >
          {contextMenu.kind === 'project' ? (
            <>
              <button
                type="button"
                onClick={() => {
                  const it = contextMenu.item
                  setContextMenu(null)
                  onOpenEditor(it.videoPath, it.eventsPath)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Open in Editor</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const { item, title } = contextMenu
                  setContextMenu(null)
                  handleStartRename(item.id, title)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Pencil className="w-3.5 h-3.5 text-[#8B8E98]" />
                  <span>Rename</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const folder = contextMenu.item.folder
                  setContextMenu(null)
                  handleOpenFolder(folder)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <FolderPlus className="w-3.5 h-3.5 text-[#8B8E98]" />
                  <span>Show in Explorer</span>
                </span>
              </button>
              <div className="my-1 border-t border-white/[0.08]" />
              <button
                type="button"
                onClick={() => {
                  const it = contextMenu.item
                  setContextMenu(null)
                  handleDeleteOne(it)
                }}
                className="mac-menu-item mac-menu-item-danger"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  const ex = contextMenu.ex
                  setContextMenu(null)
                  setPreviewExport(ex)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 text-[#D4D4D8]" />
                  <span>Quick Look Preview</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const folder = contextMenu.ex.folder
                  setContextMenu(null)
                  handleOpenFolder(folder)
                }}
                className="mac-menu-item"
              >
                <span className="flex items-center gap-2">
                  <Folder className="w-3.5 h-3.5 text-[#8B8E98]" />
                  <span>Show in Explorer</span>
                </span>
              </button>
              <div className="my-1 border-t border-white/[0.08]" />
              <button
                type="button"
                onClick={() => {
                  const ex = contextMenu.ex
                  setContextMenu(null)
                  handleDeleteExport(ex)
                }}
                className="mac-menu-item mac-menu-item-danger"
              >
                <span className="flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Export</span>
                </span>
              </button>
            </>
          )}
        </div>
      )}

      {/* ── Clean Up Short Test Recordings Sheet ─────────────────────────────── */}
      {cleanupModalOpen && (
        <div
          onClick={() => setCleanupModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-[14px] bento-island glass-elevated p-5 space-y-3.5 animate-modal-enter"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-[14px] font-semibold text-white">Clean Up Test Recordings</h3>
              <button
                onClick={() => setCleanupModalOpen(false)}
                className="mac-toolbar-btn w-6 h-6"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {tinyRecordings.length === 0 ? (
              <p className="text-[12.5px] text-[#8B8E98]">
                No short (&lt;5s) or empty test recordings found in your library.
              </p>
            ) : (
              <p className="text-[12.5px] text-[#F4F4F6]/80 leading-relaxed">
                Found <strong className="text-white">{tinyRecordings.length}</strong> short recording
                {tinyRecordings.length === 1 ? '' : 's'} under 5 seconds (totalling{' '}
                <span className="font-mono text-white">
                  {formatBytes(tinyRecordings.reduce((acc, r) => acc + r.sizeBytes, 0))}
                </span>
                ). Delete them permanently?
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                onClick={() => setCleanupModalOpen(false)}
                className="btn-studio-secondary h-[28px] px-3 text-[12.5px]"
              >
                Cancel
              </button>
              {tinyRecordings.length > 0 && (
                <button
                  onClick={handleConfirmCleanup}
                  disabled={cleaningUp}
                  className="keep-white-text h-[28px] px-3 rounded-[8px] bg-[#FF3B4E] hover:brightness-110 disabled:opacity-50 text-[12.5px] font-medium text-white"
                >
                  {cleaningUp ? 'Deleting…' : `Delete ${tinyRecordings.length} Items`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── MP4 Export Quick Look Lightbox ───────────────────────────────────── */}
      {previewExport && (
        <div
          onClick={closePreviewExport}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-6 animate-backdrop-enter"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-[14px] bento-island glass-elevated overflow-hidden animate-modal-enter"
          >
            <div className="px-4 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
              <span className="text-[13px] font-medium text-[#F4F4F6] truncate">
                {previewExport.name}
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.electronAPI.openFolder(previewExport.folder)}
                  className="btn-studio-secondary h-[26px] px-2.5 text-[11.5px]"
                >
                  Show in Explorer
                </button>
                <button
                  onClick={closePreviewExport}
                  className="mac-toolbar-btn w-6 h-6"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <video
              ref={previewVideoRef}
              src={previewExport.videoUrl}
              controls
              autoPlay
              className="w-full max-h-[70vh] bg-black"
            />
          </div>
        </div>
      )}
    </div>
  )
}
