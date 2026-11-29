import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { useNotifications } from '@/hooks/useNotifications'
import NotificationPanel from './NotificationPanel'
import { haptic } from '@/lib/haptics'

/**
 * The bell, and the count that makes someone look at it.
 *
 * Opening the panel marks everything read — not clicking each item. The
 * list is derived, so "read" is a point in time rather than a property of
 * any one row, and a badge that only clears item by item would stay lit
 * for things nobody intends to open.
 */
export default function NotificationBell({ label, floating, rail }: {
  label?: string
  floating?: boolean
  /** In the teacher's icon rail: a row like the pages under it, the label shown only while the rail is open. */
  rail?: { open: boolean }
}) {
  const { profile } = useAuth()
  const { items, unread, markAllRead, loading } = useNotifications()
  // Open on the page it was opened on, and only there. The iPhone app keeps
  // tab pages alive in the background (<Activity> in AppLayout), where
  // effects are paused, but this panel is portalled outside the hidden page,
  // so it is closed the moment the page changes, in render.
  const { pathname } = useLocation()
  const [openAt, setOpenAt] = useState<string | null>(null)
  if (openAt !== null && openAt !== pathname) setOpenAt(null)
  const open = openAt === pathname
  const setOpen = useCallback((v: boolean) => setOpenAt(v ? pathname : null), [pathname])
  const [anchor, setAnchor] = useState({ top: 0, left: 0 })
  const boxRef = useRef<HTMLDivElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)

  // Leaving the page. The tab pages stay alive in the background (React's
  // <Activity> in AppLayout): a hidden page is display:none, but this panel
  // is portalled outside it, and nothing inside a hidden page runs on time
  // (its state updates and even its effect cleanups wait for idle time,
  // which on a busy iPhone may not come), so the panel stayed up over the
  // next tab. The browser itself tells us instead: when the bell's box
  // shrinks to nothing (its page hidden), the panel's wrapper is hidden on
  // the spot, outside React. Opening it again shows it.
  const holderId = useId()
  const watcher = useRef<ResizeObserver | null>(null)

  /**
   * Where to put the panel, measured rather than assumed.
   *
   * The bell lives in the sidebar, which is narrower than the panel and
   * scrolls — so anchoring the list inside it clipped the list at the
   * sidebar's edge and drew it over the navigation. It is rendered through
   * a portal instead, which means its position has to be computed here and
   * kept inside the viewport.
   */
  const place = useCallback(() => {
    const r = boxRef.current?.getBoundingClientRect()
    if (!r) return
    const PANEL_W = 310
    const GAP = 10
    // Beside the sidebar, not below the bell. Dropping it downwards put it
    // straight over the navigation — the rows someone is most likely to
    // want next after glancing at the list.
    //
    // Measured from the sidebar rather than the bell, because the bell sits
    // inside the sidebar's padding: offsetting from the button put the
    // panel a couple of pixels back over the edge it was meant to clear.
    // On a phone there is no sidebar and the bell's own box is right.
    const side = boxRef.current?.closest('aside')?.getBoundingClientRect()
    if (side) {
      const left = Math.min(side.right + GAP, window.innerWidth - PANEL_W - GAP)
      const top = Math.min(r.top, window.innerHeight - 160)
      setAnchor({ top: Math.max(GAP, top), left: Math.max(GAP, left) })
      return
    }
    // On a phone the bell floats over the page: drop the list below it,
    // right edges lined up, so the bell stays visible above its list.
    const left = Math.min(r.right - PANEL_W, window.innerWidth - PANEL_W - GAP)
    setAnchor({ top: r.bottom + 8, left: Math.max(GAP, left) })
  }, [])

  useEffect(() => {
    if (!open) return
    place()
    window.addEventListener('resize', place)
    // Capture phase: the sidebar scrolls independently of the page, and a
    // listener on window alone never hears it.
    window.addEventListener('scroll', place, true)
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (boxRef.current?.contains(t) || panelRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open, place, setOpen])

  function toggle() {
    const holder = document.getElementById(holderId)
    // Tucked away while open (see above): what was showing is gone, so a tap opens it.
    const next = holder?.style.display === 'none' || !open
    holder?.style.removeProperty('display')
    if (next && boxRef.current) {
      // Started here, not in an effect: React stops a hidden page's effects
      // before the browser reports the size, which would cut this off.
      const box = boxRef.current
      const gone = new ResizeObserver(([e]) => {
        if (e.contentRect.width > 0 || e.contentRect.height > 0) return
        document.getElementById(holderId)?.style.setProperty('display', 'none')
        gone.disconnect()
      })
      gone.observe(box)
      watcher.current?.disconnect()
      watcher.current = gone
    }
    haptic(next ? 'nudge' : 'select')
    setOpen(next)
    if (next && unread > 0) markAllRead()
  }

  return (
    <div ref={boxRef} className={label ? 'w-full' : 'relative'}>
      {/* With a label it is a row like the navigation beside it; without
          one — a collapsed sidebar — it falls back to the icon alone. */}
      {rail ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={unread > 0 ? `Notifications, ${unread} new` : 'Notifications'}
          className="relative flex h-11 w-full shrink-0 items-center gap-3.5 overflow-hidden whitespace-nowrap rounded-[0.875rem] px-[0.9375rem] text-sm font-semibold transition-colors hover:bg-[var(--clay-bg)]"
          style={{ color: 'var(--clay-dim)' }}
        >
          <Bell className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
          <span className="min-w-0 truncate" style={{ opacity: rail.open ? 1 : 0, transition: 'opacity 120ms ease' }}>Notifications</span>
          {unread > 0 && (
            <span
              className="absolute flex items-center justify-center rounded-full text-[0.65rem] font-bold"
              style={rail.open
                ? { right: '0.625rem', top: '0.75rem', minWidth: '1.25rem', height: '1.25rem', padding: '0 0.375rem', background: 'var(--clay-accent)', color: '#fff' }
                : { left: '1.625rem', top: '0.25rem', minWidth: '1.0625rem', height: '1.0625rem', padding: '0 0.25rem', background: 'var(--clay-accent-ink)', color: '#fff', border: '2px solid var(--clay-surface)' }}
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </button>
      ) : (
      <motion.button
        onClick={toggle}
        whileTap={{ scale: 0.97 }}
        aria-label={unread > 0 ? `Notifications, ${unread} new` : 'Notifications'}
        className={
          label
            ? 'flex w-full items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition-colors hover:bg-[var(--clay-bg)]'
            : floating
              ? 'glass flex h-11 w-11 items-center justify-center rounded-full'
              : 'relative flex h-9 w-9 items-center justify-center rounded-full'
        }
        style={
          label
            ? { color: 'var(--clay-dim)' }
            : floating
              // On a phone this sits over the page rather than inside the
              // sidebar, so it needs its own surface to read as a control.
              ? { color: 'var(--clay-ink)' }
              : { background: 'var(--clay-bg)', color: 'var(--clay-ink)' }
        }
      >
        <span className="relative flex shrink-0 items-center justify-center">
          <Bell size={label || floating ? 18 : 16} />
          {!label && (
            <AnimatePresence>
              {unread > 0 && (
                <motion.span
                  initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                  className="absolute -right-2 -top-2 flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[10px] font-bold"
                  style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}
                >
                  {unread > 9 ? '9+' : unread}
                </motion.span>
              )}
            </AnimatePresence>
          )}
        </span>

        {label && <span>{label}</span>}

        {label && (
          <AnimatePresence>
            {unread > 0 && (
              <motion.span
                initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                className="ml-auto flex h-[19px] min-w-[19px] items-center justify-center rounded-full px-1.5 text-[10.5px] font-bold"
                style={{ background: 'var(--clay-accent)', color: 'var(--clay-on-accent)' }}
              >
                {unread > 9 ? '9+' : unread}
              </motion.span>
            )}
          </AnimatePresence>
        )}
      </motion.button>
      )}

      {createPortal(
        <div id={holderId}>
        <AnimatePresence>
          {open && (
            <NotificationPanel
              items={items}
              loading={loading}
              emptyText={
                profile?.role === 'teacher'
                  ? 'Nothing new from your students.'
                  : 'Nothing new. Go and practise something.'
              }
              readAt={profile?.notificationsReadAt}
              anchor={anchor}
              innerRef={panelRef}
              onClose={() => setOpen(false)}
            />
          )}
        </AnimatePresence>
        </div>,
        document.body
      )}
    </div>
  )
}
