import { useCallback, useState } from 'react'

/**
 * Watch history for the current browser session (sessionStorage): it survives a
 * page refresh but is gone once the tab is closed. Never written to the library.
 *
 * Each entry remembers the list it was played from, so "watch again" reopens
 * the player with the same sidebar.
 */

const KEY = 'mutube.history.v1'
const MAX = 40

export type HistoryEntry = {
  videoId: string
  collectionId: string
  listTitle: string
  listVideoIds: string[]
  at: number
}

function load(): HistoryEntry[] {
  try {
    const raw = sessionStorage.getItem(KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function save(entries: HistoryEntry[]) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(entries))
  } catch {
    // Storage blocked or full: history just won't survive a refresh.
  }
}

/** Newest first; re-watching a video moves it back to the front. */
export function useWatchHistory() {
  const [entries, setEntries] = useState<HistoryEntry[]>(load)

  const record = useCallback((e: Omit<HistoryEntry, 'at'>) => {
    setEntries((prev) => {
      if (prev[0]?.videoId === e.videoId) return prev
      const next = [{ ...e, at: Date.now() }, ...prev.filter((p) => p.videoId !== e.videoId)].slice(0, MAX)
      save(next)
      return next
    })
  }, [])

  return { entries, record }
}
