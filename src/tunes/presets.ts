/**
 * Built-in tunes shown under the star in "My tunes". All are public-domain
 * works, in short, simplified arrangements written for this app.
 *
 * Opening a preset and changing it, then saving, keeps a copy in "My tunes";
 * the preset itself never changes.
 */
import { newId, type Hand, type Note, type RangeId, type Tune } from './model'

export interface Preset {
  id: string
  name: string
  by: string
  make: () => Tune
}

export const isPresetId = (id: string) => id === 'example' || id.startsWith('preset-')

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const

/** "Eb5", "F#4", "C6" → MIDI number. */
export function midi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name)
  if (!m) throw new Error('Bad note name: ' + name)
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0
  return 12 * (Number(m[3]) + 1) + STEP[m[1] as keyof typeof STEP] + acc
}

/** Notes back to back, `step` beats apart, each played for `gate` of its step. */
function run(notes: string, start: number, step: number, hand: Hand, gate = 0.9): Note[] {
  return notes
    .trim()
    .split(/\s+/)
    .map((name, i) => ({ id: newId(), pitch: midi(name), start: start + i * step, dur: step * gate, hand }))
}

/** [start, note(s) joined by '+', length] in beats. */
function at(events: [number, string, number][], hand: Hand, offset = 0): Note[] {
  return events.flatMap(([start, names, dur]) =>
    names.split('+').map((name) => ({ id: newId(), pitch: midi(name), start: offset + start, dur, hand })),
  )
}

function tune(id: string, name: string, bpm: number, range: RangeId, notes: Note[]): Tune {
  return { id, name, bpm, range, notes, updatedAt: 0 }
}

// ---------------------------------------------------------------------------

/** Twinkle Twinkle Little Star (traditional). */
function twinkle(): Tune {
  const melody: [string, number][] = [
    ['C4', 1], ['C4', 1], ['G4', 1], ['G4', 1], ['A4', 1], ['A4', 1], ['G4', 2],
    ['F4', 1], ['F4', 1], ['E4', 1], ['E4', 1], ['D4', 1], ['D4', 1], ['C4', 2],
  ]
  const notes: Note[] = []
  let t = 0
  for (const [name, d] of melody) {
    notes.push({ id: newId(), pitch: midi(name), start: t, dur: d - 0.05, hand: 'R' })
    t += d
  }
  notes.push(
    ...at(
      [[0, 'C3', 3.95], [4, 'F3', 1.95], [6, 'C3', 1.95], [8, 'F3', 1.95], [10, 'C3', 1.95], [12, 'G3', 1.95], [14, 'C3', 1.95]],
      'L',
    ),
  )
  return tune('example', 'Twinkle Twinkle', 96, 'three', notes)
}

/**
 * George Gershwin, Rhapsody in Blue (1924), the opening: the clarinet's low
 * trill and run up to B♭, then the first theme with its "blue" notes over
 * simple chords. Short, simplified piano arrangement.
 */
function rhapsody(): Tune {
  const q = 0.25 // one sixteenth
  const notes: Note[] = []

  // Low trill on F, then the run up (fast, like the clarinet's smear).
  const trill = Array.from({ length: 16 }, (_, i) => (i % 2 ? 'G3' : 'F3')).join(' ')
  notes.push(...run(trill, 0, 0.125, 'R', 0.95))
  notes.push(...run('F3 G3 A3 Bb3 C4 D4 Eb4 F4 G4 A4 Bb4 C5 D5', 2, 0.125, 'R', 0.95))
  const t0 = 2 + 13 * 0.125

  // Theme, in sixteenths from t0: [column, note, length in sixteenths].
  const theme: [number, string, number][] = [
    [0, 'Eb5', 1], [1, 'F5', 1], [2, 'G5', 1], [3, 'A5', 1], [4, 'Bb5', 8],
    [12, 'Ab5', 1], [13, 'Gb5', 2], [15, 'Ab5', 1], [16, 'Gb5', 1], [17, 'Ab5', 2],
    [19, 'Gb5', 1], [20, 'F5', 2], [22, 'Eb5', 2], [24, 'D5', 2],
    [26, 'Db5', 4], [30, 'Eb5', 2], [32, 'E5', 2], [34, 'F5', 4], [38, 'D5', 2],
    [40, 'Bb4', 2], [42, 'Ab4', 4], [46, 'Gb4', 2], [48, 'F4', 4],
    [52, 'F4', 8], [60, 'D4', 3], [63, 'B3', 2], [65, 'C4', 3], [68, 'D4', 2],
    [70, 'F4', 2], [72, 'G4', 2], [74, 'F4', 2], [76, 'Ab4', 2],
  ]
  notes.push(...at(theme.map(([c, n, l]) => [c * q, n, l * q * 0.95]), 'R', t0))
  notes.push(...at([[78 * q, 'Bb4+D5', 3]], 'R', t0))

  const chords: [number, string, number][] = [
    [4, 'Bb3+D4', 8], [12, 'A3+Eb4', 8], [20, 'Ab3+D4', 6],
    [28, 'G3+Db4', 8], [36, 'Bb3+D4', 8], [44, 'A3+Eb4', 8],
    [52, 'Bb2+F3', 12], [64, 'Bb2+Ab3', 14],
  ]
  notes.push(...at(chords.map(([c, n, l]) => [c * q, n, l * q * 0.95]), 'L', t0))
  notes.push(...at([[78 * q, 'Bb2+F3+Bb3', 3]], 'L', t0))

  return tune('preset-rhapsody', 'Rhapsody in Blue', 80, 'four', notes)
}

/**
 * Nikolai Rimsky-Korsakov, Flight of the Bumblebee (1900): the buzzing
 * chromatic run down, the bumblebee theme on E, then on A, then home, and a
 * last run up. Simplified piano arrangement in A minor.
 */
function bumblebee(): Tune {
  const s = 0.25 // sixteenth notes
  const notes: Note[] = []
  let t = 0
  const rh = (seq: string) => {
    const part = run(seq, t, s, 'R')
    notes.push(...part)
    t += part.length * s
  }

  // The bee flies in: down two octaves, chromatically.
  rh('E5 D#5 D5 C#5 D5 C#5 C5 B4  C5 B4 Bb4 A4 G#4 G4 F#4 F4')
  rh('E4 D#4 D4 C#4 D4 C#4 C4 B3  C4 B3 Bb3 A3 G#3 G3 F#3 F3')

  const onE = 'E4 D#4 D4 C#4 C4 F4 E4 D#4  E4 D#4 D4 C#4 C4 C#4 D4 D#4'
  const onA = 'A4 G#4 G4 F#4 F4 Bb4 A4 G#4  A4 G#4 G4 F#4 F4 F#4 G4 G#4'

  // Left hand: a light bass note and an off-beat chord on every beat.
  const bass = (from: number, beats: number, low: string, chord: string) => {
    for (let b = 0; b < beats; b++) {
      notes.push(...at([[from + b, low, 0.22], [from + b + 0.5, chord, 0.22]], 'L'))
    }
  }

  for (const [seq, low, chord] of [
    [onE, 'A2', 'E3+A3'], [onE, 'A2', 'E3+A3'],
    [onA, 'D3', 'F3+A3'], [onA, 'D3', 'F3+A3'],
    [onE, 'A2', 'E3+A3'], [onE, 'E2', 'E3+G#3'],
  ] as const) {
    bass(t, 4, low, chord)
    rh(seq)
  }

  // Up and away, then one last buzz.
  rh('E4 F4 F#4 G4 G#4 A4 Bb4 B4 C5 C#5 D5 D#5')
  bass(t - 3, 3, 'E2', 'E3+G#3')
  notes.push(...at([[t, 'E5', 0.45], [t + 1, 'A4+A5', 0.9]], 'R'))
  notes.push(...at([[t + 1, 'A2+E3+A3', 0.9]], 'L'))

  return tune('preset-bumblebee', 'Flight of the Bumblebee', 132, 'four', notes)
}

export const PRESETS: Preset[] = [
  { id: 'example', name: 'Twinkle Twinkle', by: 'Traditional', make: twinkle },
  { id: 'preset-rhapsody', name: 'Rhapsody in Blue', by: 'George Gershwin', make: rhapsody },
  { id: 'preset-bumblebee', name: 'Flight of the Bumblebee', by: 'Nikolai Rimsky-Korsakov', make: bumblebee },
]
