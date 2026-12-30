/**
 * Saved tunes live in this browser's localStorage. Export/Import moves them
 * between devices as JSON files.
 */
import { RANGES, newId, type Note, type Tune } from './model'

const TUNES_KEY = 'tunemaker-tunes-v1'
const DRAFT_KEY = 'tunemaker-draft-v1'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function listTunes(): Tune[] {
  return read<Tune[]>(TUNES_KEY, []).sort((a, b) => b.updatedAt - a.updatedAt)
}

export function saveTune(tune: Tune): Tune {
  const saved = { ...tune, updatedAt: Date.now() }
  const others = listTunes().filter((t) => t.id !== tune.id)
  localStorage.setItem(TUNES_KEY, JSON.stringify([saved, ...others]))
  return saved
}

export function deleteTune(id: string) {
  localStorage.setItem(TUNES_KEY, JSON.stringify(listTunes().filter((t) => t.id !== id)))
}

export const loadDraft = (): Tune | null => read<Tune | null>(DRAFT_KEY, null)

export function saveDraft(tune: Tune) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(tune))
  } catch {
    // Storage full or blocked: the draft just isn't kept.
  }
}

/** Validate a tune read from a file; throws with a readable message. */
export function parseTune(text: string): Tune {
  const t = JSON.parse(text) as Partial<Tune>
  if (!t || !Array.isArray(t.notes)) throw new Error('This file is not a tune.')
  const notes: Note[] = t.notes
    .filter(
      (n) =>
        n && Number.isFinite(n.pitch) && Number.isFinite(n.start) && Number.isFinite(n.dur) && n.dur > 0,
    )
    .map((n) => ({
      id: newId(),
      pitch: Math.round(n.pitch),
      start: Math.max(0, n.start),
      dur: n.dur,
      hand: n.hand === 'L' ? 'L' : 'R',
    }))
  return {
    id: newId(),
    name: typeof t.name === 'string' && t.name ? t.name : 'Imported tune',
    bpm: Number.isFinite(t.bpm) ? Math.min(240, Math.max(30, t.bpm!)) : 100,
    range: t.range && t.range in RANGES ? t.range : 'three',
    notes,
    updatedAt: Date.now(),
  }
}

export function downloadTune(tune: Tune) {
  const { id: _id, ...rest } = tune
  const blob = new Blob([JSON.stringify(rest, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${tune.name.replace(/[^\w\- ]+/g, '').trim() || 'tune'}.tune.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
