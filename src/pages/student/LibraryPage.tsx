import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import { Panel } from '@/components/ui/Panel'
import PiecesPanel from './panels/PiecesPanel'
import PerformancesPanel from './panels/PerformancesPanel'

const TABS: { id: string; label: string }[] = [
  { id: 'pieces', label: 'Pieces' },
  { id: 'performances', label: 'Performances' },
]

/**
 * Your repertoire and the things you're preparing it for. Tab lives in the
 * URL so it survives a refresh and the back button behaves.
 *
 * The switch is the same pill pair as Sessions | Progress on Practice.
 *
 * Assignments moved to the Studio page, which only a student in a studio
 * has; an old link to the tab here goes there.
 */
export default function LibraryPage() {
  const [params, setParams] = useSearchParams()
  // A phone's Add piece sits up by the title, as Friends' + does, so the
  // filters below get the whole row. iPad and Mac keep it in the row.
  const [adding, setAdding] = useState(false)
  const raw = params.get('tab')
  if (raw === 'assignments') return <Navigate to="/student/studio" replace />
  const tab = raw === 'performances' ? raw : 'pieces'

  // The same pill switch as Sessions | Progress on Practice.
  const switcher = (mb: string) => (
      <div className={`${mb} flex p-1`} style={{ background: 'var(--clay-bg-deep)', borderRadius: 999 }} role="tablist">
        {TABS.map((t) => {
          const active = tab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setParams(t.id === 'pieces' ? {} : { tab: t.id }, { replace: true })}
              className="flex-1 py-2 text-center text-[13px] font-semibold transition-colors"
              style={{
                borderRadius: 999,
                background: active ? 'var(--clay-surface)' : 'transparent',
                color: active ? 'var(--clay-ink)' : 'var(--clay-dim)',
              }}
            >
              {t.label}
            </button>
          )
        })}
      </div>
  )

  return (
    // A phone: the card reaches down to the tab bar, as Studio's does.
    <div className="flex min-h-[calc(100dvh-8.5rem)] flex-col lg:block lg:min-h-0">
      {/* On iPad and Mac the switch sits up beside the title. */}
      <PageHeader title="Library" actions={<>
        <div className="hidden w-[300px] lg:block">{switcher('mb-0')}</div>
        {tab === 'pieces' && (
          <button type="button" data-coach="add-piece" onClick={() => setAdding(true)} aria-label="Add piece"
            className="glass flex h-11 w-11 items-center justify-center rounded-full lg:hidden" style={{ color: 'var(--clay-ink)' }}>
            <Plus size={22} />
          </button>
        )}
      </>} />
      <div className="lg:hidden">{switcher('mb-5')}</div>

      <Panel className="flex-1 lg:flex-none">
        {tab === 'pieces' && <PiecesPanel adding={adding} onAdding={setAdding} />}
        {tab === 'performances' && <PerformancesPanel />}
      </Panel>
    </div>
  )
}
