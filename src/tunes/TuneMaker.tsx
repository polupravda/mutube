/**
 * Tune Maker: a falling-notes "punchboard" above a piano keyboard.
 *
 * - Time runs upward: a note touches the keyboard when it starts, and the roll
 *   scrolls down towards the keyboard while playing.
 * - Click/tap the roll to punch a note; drag up while punching to make it long.
 *   Drag a note to move it (time and pitch), drag its top or bottom edge to
 *   stretch it. Double-click / right-click / Delete removes it.
 * - Record: the roll runs and whatever you play on the keyboard (mouse, touch
 *   or computer keys A W S E D F T G Y H U J K …) is punched in.
 * - Save keeps tunes in this browser; Export/Import moves them as JSON files.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { audio, click, voice, type Voice } from './audio'
import {
  BEATS_PER_BAR,
  RANGES,
  emptyTune,
  makeLayout,
  newId,
  noteName,
  pitchAt,
  rangeFor,
  songEnd,
  type Hand,
  type Layout,
  type Note,
  type RangeId,
  type Tune,
} from './model'
import {
  IconBroom, IconCheck, IconClose, IconExport, IconFolder, IconHand, IconHome, IconImport, IconMetronome,
  IconNew, IconNote, IconPencil, IconPiano, IconPlay, IconRecord, IconRedo, IconSave, IconStar,
  IconStop, IconToStart, IconTrash, IconUndo, IconZoom,
} from './icons'
import { PRESETS, isPresetId, type Preset } from './presets'
import { deleteTune, downloadTune, listTunes, loadDraft, parseTune, saveDraft, saveTune } from './storage'

const SNAPS: { value: number; flags: 0 | 1 | 2; label: string }[] = [
  { value: 1, flags: 0, label: 'Long steps (1 beat)' },
  { value: 0.5, flags: 1, label: 'Half steps (½ beat)' },
  { value: 0.25, flags: 2, label: 'Tiny steps (¼ beat)' },
]

const RANGE_ORDER: RangeId[] = ['two', 'three', 'four', 'full']
const BPM_MIN = 40
const BPM_MAX = 200

const ZOOMS = [24, 36, 50, 70, 100, 140]

/** Computer keys → semitones above C4. */
const PIANO_KEYS: Record<string, number> = {
  KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7,
  KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16,
}

interface Playback {
  ctxStart: number
  beatStart: number
  bpm: number
  gain: GainNode
  scheduled: Set<string>
  skip: Set<string>
  nextClick: number
  recording: boolean
  timer: number
  raf: number
}

interface Held {
  pitch: number
  v: Voice
  start: number | null // beat, when recording
  hand: Hand
}

type DragKind = 'move' | 'top' | 'bottom' | 'create'
interface Drag {
  kind: DragKind
  id: string
  pointerId: number
  x0: number
  y0: number
  grabBeat: number
  orig: Note
  moved: boolean
}

const snapTo = (v: number, s: number) => Math.round(v / s) * s

function tuneSnapshot(t: Pick<Tune, 'name' | 'bpm' | 'range' | 'notes'>) {
  return JSON.stringify([t.name, t.bpm, t.range, t.notes.map((n) => [n.pitch, n.start, n.dur, n.hand])])
}

export default function TuneMaker() {
  const initial = useMemo(() => loadDraft() ?? PRESETS[0].make(), [])

  // The tune
  const [tuneId, setTuneId] = useState(initial.id)
  const [name, setName] = useState(initial.name)
  const [bpm, setBpm] = useState(initial.bpm)
  const [range, setRange] = useState<RangeId>(initial.range)
  const [notes, setNotes] = useState<Note[]>(initial.notes)
  const [savedSnap, setSavedSnap] = useState(() =>
    listTunes().some((t) => t.id === initial.id) || isPresetId(initial.id) ? tuneSnapshot(initial) : '',
  )

  // Editing
  const [past, setPast] = useState<Note[][]>([])
  const [future, setFuture] = useState<Note[][]>([])
  const [selected, setSelected] = useState<string | null>(null)
  const [hand, setHand] = useState<Hand>('R')
  const [snap, setSnap] = useState(0.5)
  const [zoom, setZoom] = useState(2)
  const ppb = ZOOMS[zoom]

  // Transport
  const [cur, setCur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [recording, setRecording] = useState(false)
  const [metronome, setMetronome] = useState(true)
  const [pressed, setPressed] = useState<Set<number>>(new Set())

  const [library, setLibrary] = useState<Tune[] | null>(null)
  const [toast, setToast] = useState(false)
  const [nope, setNope] = useState<string | null>(null)

  const layout = useMemo(() => makeLayout(RANGES[range].low, RANGES[range].high), [range])

  // Refs mirror state for event handlers and the audio clock.
  const notesRef = useRef(notes)
  notesRef.current = notes
  const curRef = useRef(cur)
  curRef.current = cur
  const ppbRef = useRef(ppb)
  ppbRef.current = ppb
  const snapRef = useRef(snap)
  snapRef.current = snap
  const handRef = useRef(hand)
  handRef.current = hand
  const metronomeRef = useRef(metronome)
  metronomeRef.current = metronome
  const layoutRef = useRef(layout)
  layoutRef.current = layout

  const playRef = useRef<Playback | null>(null)
  const heldRef = useRef(new Map<string, Held>())
  const dragRef = useRef<Drag | null>(null)
  const rollRef = useRef<HTMLDivElement>(null)
  const lastDur = useRef(1)

  const dirty = useMemo(
    () => tuneSnapshot({ name, bpm, range, notes }) !== savedSnap,
    [name, bpm, range, notes, savedSnap],
  )

  useEffect(() => {
    saveDraft({ id: tuneId, name, bpm, range, notes, updatedAt: Date.now() })
  }, [tuneId, name, bpm, range, notes])

  useEffect(() => {
    if (!nope) return
    const t = setTimeout(() => setNope(null), 450)
    return () => clearTimeout(t)
  }, [nope])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(false), 1200)
    return () => clearTimeout(t)
  }, [toast])

  // ---- history -----------------------------------------------------------

  const pushHistory = useCallback(() => {
    const snapshot = notesRef.current
    setPast((p) => [...p.slice(-99), snapshot])
    setFuture([])
  }, [])

  const commit = useCallback(
    (next: Note[]) => {
      pushHistory()
      setNotes(next)
    },
    [pushHistory],
  )

  const undo = useCallback(() => {
    if (!past.length) return
    setFuture((f) => [notesRef.current, ...f])
    setNotes(past[past.length - 1])
    setPast(past.slice(0, -1))
  }, [past])

  const redo = useCallback(() => {
    if (!future.length) return
    setPast((p) => [...p, notesRef.current])
    setNotes(future[0])
    setFuture(future.slice(1))
  }, [future])

  const removeNote = useCallback(
    (id: string) => {
      commit(notesRef.current.filter((n) => n.id !== id))
      setSelected((s) => (s === id ? null : s))
    },
    [commit],
  )

  // ---- sound -------------------------------------------------------------

  const preview = useCallback((pitch: number) => {
    const { ctx, master } = audio()
    voice(master, pitch, ctx.currentTime).stop(ctx.currentTime + 0.3)
  }, [])

  const beatAt = (p: Playback, t: number) => p.beatStart + ((t - p.ctxStart) * p.bpm) / 60
  const timeAt = (p: Playback, b: number) => p.ctxStart + ((b - p.beatStart) * 60) / p.bpm

  const beatNow = useCallback(() => {
    const p = playRef.current
    return p ? Math.max(p.beatStart, beatAt(p, audio().ctx.currentTime)) : curRef.current
  }, [])

  // ---- keyboard (press / release) ----------------------------------------

  const press = useCallback(
    (source: string, pitch: number) => {
      if (heldRef.current.has(source)) return
      const { ctx, master } = audio()
      const p = playRef.current
      heldRef.current.set(source, {
        pitch,
        v: voice(master, pitch, ctx.currentTime),
        start: p?.recording ? beatNow() : null,
        hand: handRef.current,
      })
      setPressed((s) => new Set(s).add(pitch))
    },
    [beatNow],
  )

  const release = useCallback(
    (source: string) => {
      const h = heldRef.current.get(source)
      if (!h) return
      heldRef.current.delete(source)
      h.v.stop()
      setPressed((s) => {
        const next = new Set(s)
        if (![...heldRef.current.values()].some((o) => o.pitch === h.pitch)) next.delete(h.pitch)
        return next
      })
      const p = playRef.current
      if (h.start == null || !p?.recording) return
      const s = snapRef.current
      const end = beatNow()
      const start = Math.max(0, snapTo(h.start, s))
      const dur = Math.max(s, snapTo(end, s) - start)
      const note: Note = { id: newId(), pitch: h.pitch, start, dur, hand: h.hand }
      p.skip.add(note.id)
      commit([...notesRef.current, note])
    },
    [beatNow, commit],
  )

  const releaseAll = useCallback(() => {
    for (const k of [...heldRef.current.keys()]) release(k)
  }, [release])

  // ---- transport ---------------------------------------------------------

  const stop = useCallback(() => {
    const p = playRef.current
    if (!p) return
    releaseAll()
    playRef.current = null
    clearInterval(p.timer)
    cancelAnimationFrame(p.raf)
    const { ctx } = audio()
    p.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.03)
    setTimeout(() => p.gain.disconnect(), 300)
    setPlaying(false)
    setRecording(false)
  }, [releaseAll])

  const play = useCallback(
    (record: boolean) => {
      if (playRef.current) return
      const { ctx, master } = audio()
      const end = songEnd(notesRef.current)
      let from = curRef.current
      if (!record && from >= end - 0.01) from = 0
      setCur(from)
      const gain = ctx.createGain()
      gain.connect(master)
      const p: Playback = {
        ctxStart: ctx.currentTime + 0.08,
        beatStart: from,
        bpm,
        gain,
        scheduled: new Set(),
        skip: new Set(),
        nextClick: Math.ceil(from - 1e-6),
        recording: record,
        timer: 0,
        raf: 0,
      }
      playRef.current = p

      const schedule = () => {
        const now = ctx.currentTime
        const nowBeat = beatAt(p, now)
        const horizon = beatAt(p, now + 0.3)
        for (const n of notesRef.current) {
          if (p.scheduled.has(n.id) || p.skip.has(n.id)) continue
          const e = n.start + n.dur
          if (n.start < horizon && e > Math.max(nowBeat, p.beatStart)) {
            p.scheduled.add(n.id)
            const t0 = timeAt(p, Math.max(n.start, p.beatStart, nowBeat))
            voice(gain, n.pitch, t0).stop(timeAt(p, e))
          }
        }
        while (p.nextClick < horizon) {
          if (metronomeRef.current && (p.recording || p.nextClick >= p.beatStart)) {
            click(gain, Math.max(now, timeAt(p, p.nextClick)), p.nextClick % BEATS_PER_BAR === 0)
          }
          p.nextClick++
        }
      }
      schedule()
      p.timer = window.setInterval(schedule, 25)

      const frame = () => {
        if (playRef.current !== p) return
        const b = Math.max(p.beatStart, beatAt(p, ctx.currentTime))
        setCur(b)
        if (!p.recording && b > songEnd(notesRef.current) + 0.25) {
          stop()
          return
        }
        p.raf = requestAnimationFrame(frame)
      }
      p.raf = requestAnimationFrame(frame)
      setPlaying(true)
      setRecording(record)
      setSelected(null)
    },
    [bpm, stop],
  )

  const toStart = useCallback(() => {
    stop()
    setCur(0)
  }, [stop])

  useEffect(() => () => stop(), [stop])

  // ---- roll editing ------------------------------------------------------

  const pos = (e: { clientX: number; clientY: number }) => {
    const rect = rollRef.current!.getBoundingClientRect()
    const xUnits = ((e.clientX - rect.left) / rect.width) * layoutRef.current.whiteCount
    const beat = (rect.height - (e.clientY - rect.top)) / ppbRef.current + curRef.current
    return { xUnits, beat }
  }

  const updateNote = (id: string, patch: Partial<Note>) =>
    setNotes((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n)))

  const onRollDown = (e: React.PointerEvent) => {
    if (playRef.current || e.button !== 0) return
    const { xUnits, beat } = pos(e)
    if (beat < 0) return
    const s = snapRef.current
    const note: Note = {
      id: newId(),
      pitch: pitchAt(layoutRef.current, xUnits),
      start: Math.floor(beat / s) * s,
      dur: lastDur.current,
      hand: handRef.current,
    }
    commit([...notesRef.current, note])
    setSelected(note.id)
    preview(note.pitch)
    rollRef.current!.setPointerCapture(e.pointerId)
    dragRef.current = {
      kind: 'create', id: note.id, pointerId: e.pointerId,
      x0: e.clientX, y0: e.clientY, grabBeat: beat, orig: note, moved: false,
    }
  }

  const onNoteDown = useCallback(
    (e: React.PointerEvent, note: Note) => {
      e.stopPropagation()
      if (playRef.current || e.button !== 0) return
      const edge = (e.target as HTMLElement).dataset.edge as 'top' | 'bottom' | undefined
      setSelected(note.id)
      setHand(note.hand)
      preview(note.pitch)
      rollRef.current!.setPointerCapture(e.pointerId)
      dragRef.current = {
        kind: edge ?? 'move', id: note.id, pointerId: e.pointerId,
        x0: e.clientX, y0: e.clientY, grabBeat: pos(e).beat, orig: note, moved: false,
      }
    },
    [preview],
  )

  const onRollMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 4) return
      d.moved = true
      if (d.kind !== 'create') pushHistory()
    }
    const { xUnits, beat } = pos(e)
    const s = snapRef.current
    const o = d.orig
    const end = o.start + o.dur
    if (d.kind === 'create' || d.kind === 'top') {
      updateNote(d.id, { dur: Math.max(s, Math.ceil((beat - 1e-6) / s) * s - o.start) })
    } else if (d.kind === 'bottom') {
      const start = Math.max(0, Math.min(end - s, snapTo(beat, s)))
      updateNote(d.id, { start, dur: end - start })
    } else {
      const start = Math.max(0, snapTo(o.start + beat - d.grabBeat, s))
      const pitch = pitchAt(layoutRef.current, xUnits)
      const now = notesRef.current.find((n) => n.id === d.id)
      if (now && now.pitch !== pitch) preview(pitch)
      updateNote(d.id, { start, pitch })
    }
  }

  const onRollUp = (e: React.PointerEvent) => {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    if (d.kind !== 'move') {
      const n = notesRef.current.find((x) => x.id === d.id)
      if (n) lastDur.current = n.dur
    }
  }

  // Wheel scrolls through time (when stopped).
  useEffect(() => {
    const el = rollRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      if (playRef.current) return
      setCur((c) => Math.max(0, c - e.deltaY / ppbRef.current))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  // Ruler drag scrolls through time (touch-friendly).
  const rulerDrag = useRef<{ id: number; y0: number; c0: number } | null>(null)
  const onRulerDown = (e: React.PointerEvent) => {
    if (playRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    rulerDrag.current = { id: e.pointerId, y0: e.clientY, c0: curRef.current }
  }
  const onRulerMove = (e: React.PointerEvent) => {
    const r = rulerDrag.current
    if (!r || r.id !== e.pointerId) return
    setCur(Math.max(0, r.c0 + (e.clientY - r.y0) / ppbRef.current))
  }
  const onRulerUp = () => {
    rulerDrag.current = null
  }

  // ---- global keys -------------------------------------------------------

  useEffect(() => {
    const typing = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName))
    const down = (e: KeyboardEvent) => {
      if (typing(e.target) || library) return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.code === 'KeyZ') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod) return
      if (e.code === 'Space') {
        e.preventDefault()
        if (playRef.current) stop()
        else play(false)
        return
      }
      if ((e.code === 'Delete' || e.code === 'Backspace') && selected) {
        e.preventDefault()
        removeNote(selected)
        return
      }
      const semi = PIANO_KEYS[e.code]
      if (semi != null && !e.repeat) {
        const pitch = 60 + semi
        if (pitch >= layoutRef.current.low && pitch <= layoutRef.current.high) press('key:' + e.code, pitch)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (PIANO_KEYS[e.code] != null) release('key:' + e.code)
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', releaseAll)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', releaseAll)
    }
  }, [library, selected, play, stop, undo, redo, removeNote, press, release, releaseAll])

  // ---- tunes -------------------------------------------------------------

  const loadTune = (t: Tune, saved: boolean) => {
    stop()
    setTuneId(t.id)
    setName(t.name)
    setBpm(t.bpm)
    const r = rangeFor(t.notes, t.range)
    setRange(r)
    setNotes(t.notes)
    setPast([])
    setFuture([])
    setSelected(null)
    setCur(0)
    setSavedSnap(saved ? tuneSnapshot({ ...t, range: r }) : '')
    setLibrary(null)
  }

  const onSave = () => {
    const id = isPresetId(tuneId) ? newId() : tuneId
    const t = saveTune({ id, name: name.trim() || 'My tune', bpm, range, notes, updatedAt: 0 })
    setTuneId(t.id)
    setName(t.name)
    setSavedSnap(tuneSnapshot(t))
    setToast(true)
  }

  const onNew = () => {
    if (dirty && notes.length && !confirm('Start a new tune? Unsaved changes will be lost.')) return
    loadTune(emptyTune(), false)
  }

  const onImport = (file: File) => {
    file
      .text()
      .then((text) => loadTune(parseTune(text), false))
      .catch((err) => alert(err instanceof Error ? err.message : 'Could not read that file.'))
  }

  /** Make the keyboard smaller or bigger; shake the button if notes would fall off. */
  const stepRange = (dir: -1 | 1) => {
    const r = RANGE_ORDER[RANGE_ORDER.indexOf(range) + dir]
    if (!r) return
    if (notes.some((n) => n.pitch < RANGES[r].low || n.pitch > RANGES[r].high)) {
      setNope(dir < 0 ? 'keys-' : 'keys+')
      return
    }
    setRange(r)
  }

  /** Wipe every note (undo brings them back). */
  const clearBoard = () => {
    if (!notes.length || playRef.current) return
    commit([])
    setSelected(null)
    setCur(0)
  }

  // ---- render ------------------------------------------------------------

  const end = songEnd(notes)
  const totalBeats = Math.ceil((Math.max(end, cur) + 64) / 16) * 16
  const sel = notes.find((n) => n.id === selected) ?? null

  // Keys lit by the music right now (colour by hand), plus keys held by the player.
  const lit = new Map<number, Hand>()
  if (playing) for (const n of notes) if (n.start <= cur && cur < n.start + n.dur) lit.set(n.pitch, n.hand)

  const live = recording
    ? [...heldRef.current.values()].filter((h) => h.start != null)
    : []

  const layerStyle = {
    height: totalBeats * ppb,
    transform: `translateY(${cur * ppb}px)`,
    backgroundSize: `100% ${ppb * BEATS_PER_BAR}px, 100% ${ppb}px`,
  }

  return (
    <div className="tm">
      <header className="tm-bar">
        <a className="tm-ico tm-home" href="../" title="Home" aria-label="Home"><IconHome /></a>

        <div className="tm-island">
          <IcoBtn label="Back to the start" onClick={toStart}><IconToStart /></IcoBtn>
          <IcoBtn
            label={playing && !recording ? 'Stop (Space)' : 'Play (Space)'}
            className={'tm-play' + (playing && !recording ? ' on' : '')}
            onClick={() => (playing ? stop() : play(false))}
          >
            {playing && !recording ? <IconStop /> : <IconPlay />}
          </IcoBtn>
          <IcoBtn
            label={recording ? 'Stop recording' : 'Record: play the piano while the notes run'}
            className={'tm-rec' + (recording ? ' on' : '')}
            onClick={() => (recording ? stop() : (stop(), play(true)))}
          >
            {recording ? <IconStop /> : <IconRecord />}
          </IcoBtn>
        </div>

        <div className="tm-island tm-speed" title={`Speed: ${bpm} beats a minute`}>
          <button
            className="tm-emoji"
            onClick={() => setBpm((b) => Math.max(BPM_MIN, b - 10))}
            disabled={playing}
            aria-label="Slower"
          >🐢</button>
          <input
            type="range"
            min={BPM_MIN}
            max={BPM_MAX}
            step={2}
            value={bpm}
            disabled={playing}
            onChange={(e) => setBpm(Number(e.target.value))}
            aria-label="Speed"
          />
          <button
            className="tm-emoji"
            onClick={() => setBpm((b) => Math.min(BPM_MAX, b + 10))}
            disabled={playing}
            aria-label="Faster"
          >🐇</button>
          <IcoBtn
            label={metronome ? 'Tick-tock is on' : 'Tick-tock is off'}
            className={'tm-toggle' + (metronome ? ' on' : '')}
            onClick={() => setMetronome((m) => !m)}
          >
            <IconMetronome />
          </IcoBtn>
        </div>

        <div className="tm-island">
          {(['L', 'R'] as Hand[]).map((h) => (
            <IcoBtn
              key={h}
              label={h === 'L' ? 'Blue notes (left hand)' : 'Red notes (right hand)'}
              className={`tm-hand tm-hand--${h}` + (hand === h ? ' on' : '')}
              onClick={() => {
                setHand(h)
                if (sel && sel.hand !== h) commit(notes.map((n) => (n.id === sel.id ? { ...n, hand: h } : n)))
              }}
            >
              <IconHand left={h === 'L'} />
            </IcoBtn>
          ))}
          <span className="tm-sep" />
          {SNAPS.map((sn) => (
            <IcoBtn
              key={sn.value}
              label={sn.label}
              className={'tm-toggle tm-small' + (snap === sn.value ? ' on' : '')}
              onClick={() => setSnap(sn.value)}
            >
              <IconNote flags={sn.flags} />
            </IcoBtn>
          ))}
        </div>

        <div className="tm-island">
          <IcoBtn label="See more of the song" className="tm-small" onClick={() => setZoom((z) => Math.max(0, z - 1))} disabled={zoom === 0}>
            <IconZoom plus={false} />
          </IcoBtn>
          <IcoBtn label="Make notes bigger" className="tm-small" onClick={() => setZoom((z) => Math.min(ZOOMS.length - 1, z + 1))} disabled={zoom === ZOOMS.length - 1}>
            <IconZoom plus />
          </IcoBtn>
          <IcoBtn
            label="Fewer piano keys"
            className={'tm-small' + (nope === 'keys-' ? ' is-nope' : '')}
            onClick={() => stepRange(-1)}
            disabled={range === RANGE_ORDER[0]}
          >
            <IconPiano big={false} />
          </IcoBtn>
          <IcoBtn
            label="More piano keys"
            className={'tm-small' + (nope === 'keys+' ? ' is-nope' : '')}
            onClick={() => stepRange(1)}
            disabled={range === RANGE_ORDER[RANGE_ORDER.length - 1]}
          >
            <IconPiano big />
          </IcoBtn>
        </div>

        <div className="tm-island">
          <IcoBtn label="Undo (⌘Z)" className="tm-small" onClick={undo} disabled={!past.length || playing}><IconUndo /></IcoBtn>
          <IcoBtn label="Redo (⇧⌘Z)" className="tm-small" onClick={redo} disabled={!future.length || playing}><IconRedo /></IcoBtn>
          <IcoBtn label="Throw away this note (Delete)" className="tm-small tm-trash" onClick={() => sel && removeNote(sel.id)} disabled={!sel}><IconTrash /></IcoBtn>
          <IcoBtn label="Clear the board" className="tm-small tm-clear" onClick={clearBoard} disabled={!notes.length || playing}><IconBroom /></IcoBtn>
        </div>

        <div className="tm-island tm-right">
          <IcoBtn
            label={dirty || isPresetId(tuneId) ? 'Keep this tune in my folder' : 'Kept in my folder'}
            className={'tm-save' + (dirty || isPresetId(tuneId) ? '' : ' is-done')}
            onClick={onSave}
            disabled={!dirty && !isPresetId(tuneId)}
          >
            {dirty || isPresetId(tuneId) ? <IconSave /> : <IconCheck />}
          </IcoBtn>
          <IcoBtn label="My tunes" onClick={() => setLibrary(listTunes())}><IconFolder /></IcoBtn>
          <IcoBtn label="New tune" onClick={onNew}><IconNew /></IcoBtn>
        </div>
      </header>

      <div className="tm-stage">
        <div
          className="tm-ruler"
          onPointerDown={onRulerDown}
          onPointerMove={onRulerMove}
          onPointerUp={onRulerUp}
          onPointerCancel={onRulerUp}
          title="Drag to scroll"
        >
          <div className="tm-layer tm-layer--ruler" style={{ height: totalBeats * ppb, transform: `translateY(${cur * ppb}px)` }}>
            {Array.from({ length: totalBeats / BEATS_PER_BAR }, (_, i) => (
              <span key={i} className="tm-bar-no" style={{ bottom: i * BEATS_PER_BAR * ppb }}>{i + 1}</span>
            ))}
          </div>
        </div>

        <div
          className={'tm-roll' + (playing ? ' is-playing' : '')}
          ref={rollRef}
          onPointerDown={onRollDown}
          onPointerMove={onRollMove}
          onPointerUp={onRollUp}
          onPointerCancel={onRollUp}
          onContextMenu={(e) => e.preventDefault()}
        >
          <label className="tm-title" onPointerDown={(e) => e.stopPropagation()} title="Tune name">
            <IconPencil />
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label="Tune name"
              maxLength={60}
              size={Math.max(4, name.length)}
            />
          </label>
          <KeyLines layout={layout} />
          <div className="tm-layer" style={layerStyle}>
            <NotesLayer
              notes={notes}
              layout={layout}
              ppb={ppb}
              selected={selected}
              onNoteDown={onNoteDown}
              onRemove={removeNote}
            />
            {live.map((h, i) => {
              const k = layout.byMidi.get(h.pitch)
              if (!k || h.start == null) return null
              return (
                <div
                  key={'live' + i}
                  className={`tm-note tm-note--${h.hand}` + (k.black ? ' is-black' : '') + ' is-live'}
                  style={{
                    left: `calc(${(k.x / layout.whiteCount) * 100}% + 1px)`,
                    width: `calc(${(k.w / layout.whiteCount) * 100}% - 2px)`,
                    bottom: h.start * ppb,
                    height: Math.max(2, (cur - h.start) * ppb),
                  }}
                />
              )
            })}
          </div>
          {!notes.length && !playing && (
            <div className="tm-empty" aria-hidden="true">
              <span className="tm-ghost" />
              <span className="tm-finger">👆</span>
            </div>
          )}
        </div>

        <div className="tm-corner" />

        <Keyboard
          layout={layout}
          lit={lit}
          pressed={pressed}
          onPress={press}
          onRelease={release}
        />
      </div>

      {toast && <div className="tm-toast" role="status" aria-label="Saved"><IconCheck /></div>}

      {library && (
        <Library
          tunes={library}
          onOpen={(t) => loadTune(t, true)}
          onPreset={(p) => loadTune(p.make(), true)}
          onDelete={(t) => {
            if (!confirm(`Delete “${t.name}”?`)) return
            deleteTune(t.id)
            setLibrary(listTunes())
          }}
          onExport={() => downloadTune({ id: tuneId, name, bpm, range, notes, updatedAt: Date.now() })}
          onImport={onImport}
          onClose={() => setLibrary(null)}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------

/** Vertical lines at every B|C and E|F boundary, like a piano's groups. */
const KeyLines = memo(function KeyLines({ layout }: { layout: Layout }) {
  return (
    <div className="tm-lines">
      {layout.keys
        .filter((k) => !k.black && (k.midi % 12 === 0 || k.midi % 12 === 5) && k.midi !== layout.low)
        .map((k) => (
          <span
            key={k.midi}
            className={k.midi % 12 === 0 ? 'is-c' : ''}
            style={{ left: `${(k.x / layout.whiteCount) * 100}%` }}
          />
        ))}
    </div>
  )
})

const NotesLayer = memo(function NotesLayer({
  notes,
  layout,
  ppb,
  selected,
  onNoteDown,
  onRemove,
}: {
  notes: Note[]
  layout: Layout
  ppb: number
  selected: string | null
  onNoteDown: (e: React.PointerEvent, n: Note) => void
  onRemove: (id: string) => void
}) {
  return (
    <>
      {notes.map((n) => {
        const k = layout.byMidi.get(n.pitch)
        if (!k) return null
        const h = n.dur * ppb
        return (
          <div
            key={n.id}
            className={
              `tm-note tm-note--${n.hand}` +
              (k.black ? ' is-black' : '') +
              (n.id === selected ? ' is-selected' : '')
            }
            style={{
              left: `calc(${(k.x / layout.whiteCount) * 100}% + 1px)`,
              width: `calc(${(k.w / layout.whiteCount) * 100}% - 2px)`,
              bottom: n.start * ppb,
              height: h,
              ['--handle' as string]: `${Math.min(12, h / 3)}px`,
            }}
            onPointerDown={(e) => onNoteDown(e, n)}
            onDoubleClick={() => onRemove(n.id)}
            onContextMenu={(e) => {
              e.preventDefault()
              onRemove(n.id)
            }}
          >
            <span className="tm-label">{noteName(n.pitch)}</span>
            <span className="tm-edge tm-edge--top" data-edge="top" />
            <span className="tm-edge tm-edge--bottom" data-edge="bottom" />
          </div>
        )
      })}
    </>
  )
})

function Keyboard({
  layout,
  lit,
  pressed,
  onPress,
  onRelease,
}: {
  layout: Layout
  lit: Map<number, Hand>
  pressed: Set<number>
  onPress: (source: string, pitch: number) => void
  onRelease: (source: string) => void
}) {
  const handlers = (midi: number) => ({
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault()
      // Let the pointer slide onto other keys (glissando).
      e.currentTarget.releasePointerCapture(e.pointerId)
      onPress('ptr:' + e.pointerId, midi)
    },
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.buttons & 1) onPress('ptr:' + e.pointerId, midi)
    },
    onPointerLeave: (e: React.PointerEvent) => onRelease('ptr:' + e.pointerId),
    onPointerUp: (e: React.PointerEvent) => onRelease('ptr:' + e.pointerId),
    onPointerCancel: (e: React.PointerEvent) => onRelease('ptr:' + e.pointerId),
  })
  const cls = (midi: number) => {
    const hand = lit.get(midi)
    return (hand ? ` is-lit tm-key--${hand}` : '') + (pressed.has(midi) ? ' is-pressed' : '')
  }
  return (
    <div className="tm-keys" onContextMenu={(e) => e.preventDefault()}>
      {layout.keys.map((k) => (
        <div
          key={k.midi}
          className={(k.black ? 'tm-key tm-key--black' : 'tm-key tm-key--white') + cls(k.midi)}
          style={{
            left: `${(k.x / layout.whiteCount) * 100}%`,
            width: `${(k.w / layout.whiteCount) * 100}%`,
          }}
          {...handlers(k.midi)}
        >
          {!k.black && k.midi % 12 === 0 && <span className="tm-key-c">C{k.midi / 12 - 1}</span>}
        </div>
      ))}
    </div>
  )
}

function Library({
  tunes,
  onOpen,
  onPreset,
  onDelete,
  onExport,
  onImport,
  onClose,
}: {
  tunes: Tune[]
  onOpen: (t: Tune) => void
  onPreset: (p: Preset) => void
  onDelete: (t: Tune) => void
  onExport: () => void
  onImport: (f: File) => void
  onClose: () => void
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="tm-modal" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="tm-panel" role="dialog" aria-label="My tunes">
        <div className="tm-panel-head">
          <h2><IconFolder /></h2>
          <IcoBtn label="Close" className="tm-small" onClick={onClose}><IconClose /></IcoBtn>
        </div>
        <ul className="tm-list">
          {tunes.map((t) => (
            <li key={t.id}>
              <button className="tm-open" onClick={() => onOpen(t)}>
                <span className="tm-mini" aria-hidden="true">
                  {t.notes.slice(0, 40).map((n, i) => (
                    <i key={i} className={'is-' + n.hand} style={{ left: `${(n.start / Math.max(1, songEnd(t.notes))) * 100}%`, bottom: `${((n.pitch - 36) / 60) * 100}%` }} />
                  ))}
                </span>
                <strong>{t.name}</strong>
              </button>
              <IcoBtn label={`Throw away “${t.name}”`} className="tm-small tm-trash" onClick={() => onDelete(t)}><IconTrash /></IcoBtn>
            </li>
          ))}
          {PRESETS.map((p) => (
            <li key={p.id}>
              <button className="tm-open" onClick={() => onPreset(p)}>
                <span className="tm-star"><IconStar /></span>
                <span className="tm-open-text">
                  <strong>{p.name}</strong>
                  <small>{p.by}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="tm-panel-foot">
          <IcoBtn label="Save this tune as a file" className="tm-small" onClick={onExport}><IconExport /></IcoBtn>
          <IcoBtn label="Open a tune file" className="tm-small" onClick={() => fileRef.current?.click()}><IconImport /></IcoBtn>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) onImport(f)
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </div>
  )
}

/** A round icon button; the label is its tooltip and its name for screen readers. */
function IcoBtn({
  label,
  className = '',
  children,
  ...rest
}: { label: string; className?: string; children: React.ReactNode } & Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'className' | 'children'
>) {
  return (
    <button type="button" className={'tm-ico ' + className} title={label} aria-label={label} {...rest}>
      {children}
    </button>
  )
}
