import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, Command } from 'lucide-react'
import { APP_NAME } from '../constants/brand'

export interface CommandAction {
  id: string
  label: string
  category: string
  shortcut?: string
  icon?: React.ReactNode
  disabled?: boolean
  onRun: () => void
}

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  actions: CommandAction[]
}

export default function CommandPalette({ open, onClose, actions }: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const visible = actions.filter((a) => !a.disabled)
    if (!q) return visible
    return visible.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    )
  }, [actions, query])

  useEffect(() => {
    if (open) {
      setQuery('')
      setActiveIndex(0)
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [open])

  useEffect(() => {
    setActiveIndex((prev) =>
      filtered.length === 0 ? 0 : Math.max(0, Math.min(filtered.length - 1, prev))
    )
  }, [filtered.length])

  useEffect(() => {
    if (!open) return
    const targetBtn = itemRefs.current[activeIndex]
    targetBtn?.scrollIntoView({ block: 'nearest' })
  }, [open, activeIndex])

  useEffect(() => {
    setActiveIndex(0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const safeIdx = filtered.length === 0 ? 0 : Math.max(0, Math.min(filtered.length - 1, activeIndex))
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        setActiveIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0))
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        setActiveIndex((i) =>
          filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
        )
      } else if (e.key === 'Enter' && filtered[safeIdx]) {
        e.preventDefault()
        const target = filtered[safeIdx]
        onClose()
        target.onRun()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, filtered, activeIndex, onClose])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-[14px] bento-island glass-elevated overflow-hidden"
          >
            {/* Spotlight Search bar */}
            <div className="flex items-center gap-2.5 px-3.5 py-2.5 border-b border-white/[0.08]">
              <Search className="w-4 h-4 text-[#8E929B] shrink-0" strokeWidth={1.7} />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${APP_NAME} commands…`}
                className="flex-1 bg-transparent text-[13.5px] text-[#F4F4F6] placeholder-[#8B8E98]/70 focus:outline-none"
              />
              <kbd className="kbd-cap">ESC</kbd>
            </div>

            {/* Action list */}
            <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
              {filtered.length === 0 ? (
                <p className="text-[12px] text-[#8B8E98] text-center py-8">
                  No matching commands found.
                </p>
              ) : (
                filtered.map((action, idx) => {
                  const selected = idx === activeIndex
                  return (
                    <button
                      key={action.id}
                      ref={(el) => {
                        itemRefs.current[idx] = el
                      }}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        onClose()
                        action.onRun()
                      }}
                      className={`mac-menu-item !h-[32px] px-2.5 ${
                        selected ? 'is-focused' : ''
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={selected ? 'text-[#090A0C]' : 'text-[#8B8E98]'}>
                          {action.icon ?? <Command className="w-3.5 h-3.5" strokeWidth={1.6} />}
                        </span>
                        <div className="min-w-0 flex items-baseline gap-2">
                          <span className="text-[13px] font-medium truncate">{action.label}</span>
                          <span
                            className={`text-[10.5px] font-mono truncate ${
                              selected ? 'text-[#090A0C]/75' : 'text-[#8B8E98]'
                            }`}
                          >
                            {action.category}
                          </span>
                        </div>
                      </div>
                      {action.shortcut && (
                        <kbd className={`kbd-cap shrink-0 ${selected ? '!bg-[#090A0C]/15 !border-[#090A0C]/25 !text-[#090A0C]' : ''}`}>
                          {action.shortcut}
                        </kbd>
                      )}
                    </button>
                  )
                })
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
