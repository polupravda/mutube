import { type Video, videoName } from '../../types'

export type HistoryItem = { video: Video; listTitle: string }

/**
 * "Watched today": a horizontal strip of this browser session's videos, newest
 * first, at the top of both home views. Hidden until something has been watched.
 */
export function HistoryRow({ items, onPick }: { items: HistoryItem[]; onPick: (index: number) => void }) {
  if (!items.length) return null
  return (
    <section className="history-section">
      <h2 className="section-title">🕘 Watched today</h2>
      <div className="history-row">
        {items.map((it, i) => (
          <button key={it.video.id} className="big-card video-tile feed-tile history-tile" onClick={() => onPick(i)}>
            <span className="thumb-wrap">
              <img src={it.video.thumbnailUrl} alt="" className="thumb" />
            </span>
            <span className="tile-name">{videoName(it.video)}</span>
            <span className="tile-channel">{it.listTitle}</span>
          </button>
        ))}
      </div>
    </section>
  )
}
