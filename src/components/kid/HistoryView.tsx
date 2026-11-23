import { useLayoutEffect } from 'react'
import { formatDuration } from '../../api/youtube'
import { type Video, videoName } from '../../types'
import { FloatingControls } from './FloatingControls'
import { HeaderLogo } from './HeaderLogo'

export type HistoryItem = { video: Video; listTitle: string; at: number }

/** Header button that opens the watch history (both home views). */
export function HistoryButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="history-btn" onClick={onClick} aria-label="Watch history" title="Watch history">
      <HistoryIcon />
      <span className="btn-label">History</span>
    </button>
  )
}

function dayLabel(at: number): string {
  const d = new Date(at)
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return 'Today'
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })
}

/**
 * YouTube-style watch history: newest first, grouped by day, one row per video
 * (thumbnail with duration on the left, title and source list on the right).
 * Read-only on purpose: kids can't clear it, so a grown-up can look later.
 */
export function HistoryView({
  items,
  onPick,
  onBack,
  onHome,
}: {
  items: HistoryItem[]
  onPick: (index: number) => void
  onBack: () => void
  onHome: () => void
}) {
  useLayoutEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  const groups: { label: string; rows: { item: HistoryItem; index: number }[] }[] = []
  items.forEach((item, index) => {
    const label = dayLabel(item.at)
    const last = groups[groups.length - 1]
    if (last?.label === label) last.rows.push({ item, index })
    else groups.push({ label, rows: [{ item, index }] })
  })

  return (
    <div className="kid kid-history">
      <FloatingControls onBack={onBack} />
      <header className="kid-header">
        <span className="header-side" />
        <HeaderLogo onHome={onHome} />
        <span className="header-side" />
      </header>

      <main className="history-page">
        <h1 className="history-heading">Watch history</h1>
        {items.length === 0 ? (
          <div className="kid-empty">
            <p className="big">Nothing watched yet 📺</p>
            <p>Videos you watch will show up here.</p>
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.label} className="history-group">
              <h2 className="history-day">{g.label}</h2>
              {g.rows.map(({ item, index }) => (
                <button key={item.video.id} className="history-item" onClick={() => onPick(index)}>
                  <span className="history-thumb">
                    <img src={item.video.thumbnailUrl} alt="" />
                    {item.video.durationSeconds > 0 && (
                      <span className="duration-badge">{formatDuration(item.video.durationSeconds)}</span>
                    )}
                  </span>
                  <span className="history-meta">
                    <span className="history-title">{videoName(item.video)}</span>
                    <span className="history-sub">{item.listTitle}</span>
                    <span className="history-sub">
                      Watched at {new Date(item.at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </span>
                </button>
              ))}
            </section>
          ))
        )}
      </main>
    </div>
  )
}

/** Clock with a counter-clockwise arrow: the usual "history" glyph. */
function HistoryIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6" />
      <path d="M3 3.5V8h4.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}
