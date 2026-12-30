/**
 * A small Web Audio piano-ish synth. No samples, nothing to download, so it
 * works offline and instantly.
 */

let ctx: AudioContext | null = null
let master: GainNode | null = null

export function audio(): { ctx: AudioContext; master: GainNode } {
  if (!ctx) {
    ctx = new AudioContext()
    const comp = ctx.createDynamicsCompressor()
    comp.connect(ctx.destination)
    master = ctx.createGain()
    master.gain.value = 0.35
    master.connect(comp)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return { ctx, master: master! }
}

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

export interface Voice {
  stop(at?: number): void
}

/** Start a note at `t0` (AudioContext time) into `dest`; stop it later with stop(). */
export function voice(dest: AudioNode, midi: number, t0: number): Voice {
  const c = dest.context as AudioContext
  const f = freq(midi)
  const peak = 0.5 * Math.min(1, 1.3 - (midi - 60) / 80)

  const env = c.createGain()
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(peak, t0 + 0.008)
  env.gain.setTargetAtTime(peak * 0.22, t0 + 0.01, 0.45)

  const tone = c.createBiquadFilter()
  tone.type = 'lowpass'
  tone.frequency.value = Math.min(9000, f * 7)
  tone.connect(env)
  env.connect(dest)

  const oscs: OscillatorNode[] = []
  const partial = (type: OscillatorType, mult: number, gain: number) => {
    const o = c.createOscillator()
    o.type = type
    o.frequency.value = f * mult
    const g = c.createGain()
    g.gain.value = gain
    o.connect(g)
    g.connect(tone)
    o.start(t0)
    oscs.push(o)
  }
  partial('triangle', 1, 0.8)
  partial('sine', 2, 0.25)
  partial('sine', 3, 0.08)

  let stopped = false
  return {
    stop(at) {
      if (stopped) return
      stopped = true
      const t = Math.max(at ?? c.currentTime, t0 + 0.02)
      env.gain.setTargetAtTime(0, t, 0.07)
      for (const o of oscs) o.stop(t + 0.6)
      oscs[0].onended = () => env.disconnect()
    },
  }
}

/** A short metronome tick. */
export function click(dest: AudioNode, t: number, accent: boolean) {
  const c = dest.context as AudioContext
  const o = c.createOscillator()
  o.frequency.value = accent ? 1600 : 1100
  const g = c.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.2, t + 0.002)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
  o.connect(g)
  g.connect(dest)
  o.start(t)
  o.stop(t + 0.06)
}
