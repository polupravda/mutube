/**
 * Tune Maker data model and keyboard geometry.
 *
 * Self-contained: nothing here (or anywhere in src/tunes/) imports Mutube code,
 * so the whole folder can move to its own app later.
 *
 * Time is measured in beats (quarter notes), pitch in MIDI numbers (60 = C4).
 */

export type Hand = 'L' | 'R'

export interface Note {
  id: string
  pitch: number
  start: number // beats from the beginning
  dur: number // beats
  hand: Hand
}

export type RangeId = 'two' | 'three' | 'four' | 'full'

export interface Tune {
  id: string
  name: string
  bpm: number
  range: RangeId
  notes: Note[]
  updatedAt: number
}

export const RANGES: Record<RangeId, { label: string; low: number; high: number }> = {
  two: { label: '2 octaves', low: 60, high: 84 },
  three: { label: '3 octaves', low: 48, high: 84 },
  four: { label: '4 octaves', low: 36, high: 84 },
  full: { label: 'Full piano', low: 21, high: 108 },
}

export const BEATS_PER_BAR = 4

const NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']
const BLACK = new Set([1, 3, 6, 8, 10])

export const isBlack = (midi: number) => BLACK.has(midi % 12)
export const noteName = (midi: number) => NAMES[midi % 12]
export const fullName = (midi: number) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1)

export interface KeyGeom {
  midi: number
  black: boolean
  /** Left edge and width in white-key units. */
  x: number
  w: number
}

export interface Layout {
  low: number
  high: number
  whiteCount: number
  keys: KeyGeom[]
  byMidi: Map<number, KeyGeom>
}

const BLACK_W = 0.62

/** Piano geometry: white keys side by side, black keys straddling their gap. */
export function makeLayout(low: number, high: number): Layout {
  const keys: KeyGeom[] = []
  let white = 0
  for (let m = low; m <= high; m++) {
    if (isBlack(m)) {
      keys.push({ midi: m, black: true, x: white - BLACK_W / 2, w: BLACK_W })
    } else {
      keys.push({ midi: m, black: false, x: white, w: 1 })
      white++
    }
  }
  return { low, high, whiteCount: white, keys, byMidi: new Map(keys.map((k) => [k.midi, k])) }
}

/** Which key is under a horizontal position (white-key units)? Black keys win. */
export function pitchAt(layout: Layout, xUnits: number): number {
  for (const k of layout.keys) {
    if (k.black && xUnits >= k.x && xUnits < k.x + k.w) return k.midi
  }
  const whites = layout.keys.filter((k) => !k.black)
  const i = Math.max(0, Math.min(whites.length - 1, Math.floor(xUnits)))
  return whites[i].midi
}

/** Smallest range preset that holds every note. */
export function rangeFor(notes: Note[], current: RangeId): RangeId {
  const order: RangeId[] = ['two', 'three', 'four', 'full']
  const fits = (r: RangeId) =>
    notes.every((n) => n.pitch >= RANGES[r].low && n.pitch <= RANGES[r].high)
  if (fits(current)) return current
  return order.find(fits) ?? 'full'
}

export const songEnd = (notes: Note[]) => notes.reduce((e, n) => Math.max(e, n.start + n.dur), 0)

export const newId = () => Math.random().toString(36).slice(2, 10)

export function emptyTune(): Tune {
  return { id: newId(), name: 'My tune', bpm: 100, range: 'three', notes: [], updatedAt: Date.now() }
}
