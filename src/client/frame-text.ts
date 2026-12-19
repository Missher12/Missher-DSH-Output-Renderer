/** A demand-driven frame clock. No timers and no fixed 30/60 Hz cap. */
import type { Motion } from '../preferences.ts'

export interface FrameClock {
  request(callback: (time: number) => void): number
  cancel(id: number): void
}

/**
 * Coalesce incoming chunks on the next display frame. Smooth mode drains its
 * backlog in at most 96 ms of visible frame time, independently of refresh rate.
 * Only smooth output segments the changing suffix; the final open grapheme waits for the
 * next chunk or settlement. Stop/correction always publishes exact source text.
 */
export class FrameText {
  private target: string
  private shown: string
  private boundaries: number[] = []
  private openStart = 0
  private frame: number | undefined
  private lastTime: number | undefined
  private debtStart: number | undefined
  private disposed = false
  private running = false
  private motion: Motion = 'fade'
  private reduced = false
  private segmented = false
  private segmenter: Intl.Segmenter | undefined

  constructor(initial: string, private readonly clock: FrameClock, private readonly publish: (text: string) => void) {
    this.target = initial
    this.shown = initial
  }

  update(text: string, running: boolean, motion: Motion, reduced = false): void {
    if (this.disposed) return
    // V8 can compare a sliced UTF-16 prefix in bulk, including a trailing high surrogate.
    const appended = text.slice(0, this.target.length) === this.target
    const changed = text !== this.target
    this.target = text
    this.running = running
    this.motion = motion
    this.reduced = reduced
    if (!running || reduced || !appended) {
      this.flush()
      return
    }
    if (motion !== 'smooth') this.clearSegments()
    else if (text !== this.shown && (changed || !this.segmented)) this.segment(text, appended && this.segmented)
    if (this.target !== this.shown && this.frame === undefined) this.frame = this.clock.request(this.tick)
  }

  /** Flush when a page is hidden, a turn stops, or its source is replaced. */
  flush(): void {
    if (this.frame !== undefined) this.clock.cancel(this.frame)
    this.frame = undefined
    this.lastTime = undefined
    this.debtStart = undefined
    this.clearSegments()
    this.emit(this.target)
  }

  dispose(): void {
    this.disposed = true
    if (this.frame !== undefined) this.clock.cancel(this.frame)
    this.frame = undefined
    this.clearSegments()
  }

  private emit(text: string): void {
    if (text === this.shown || this.disposed) return
    this.shown = text
    this.publish(text)
  }

  private segment(text: string, appended: boolean): void {
    this.segmenter ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    const start = appended ? this.openStart : 0
    if (appended) { while ((this.boundaries.at(-1) ?? 0) > start) this.boundaries.pop() }
    else this.boundaries = []
    const tail = text.charCodeAt(text.length - 1)
    // An incomplete UTF-16 pair may join the previous grapheme once its low surrogate arrives.
    const suffix = tail >= 0xd800 && tail <= 0xdbff ? text.slice(start, -1) : text.slice(start)
    let last = start
    for (const part of this.segmenter.segment(suffix)) {
      last = start + part.index
      this.boundaries.push(last + part.segment.length)
    }
    this.openStart = last
    this.segmented = true
  }

  private clearSegments(): void {
    if (!this.segmented) return
    this.boundaries = []
    this.openStart = 0
    this.segmented = false
  }

  private readonly tick = (now: number): void => {
    this.frame = undefined
    if (this.disposed) return
    if (!this.running || this.reduced || this.motion === 'fade') { this.flush(); return }
    const available = this.openStart
    if (available <= this.shown.length) {
      this.lastTime = undefined
      this.debtStart = undefined
      return
    }
    this.debtStart ??= now
    const dt = this.lastTime === undefined ? 0 : Math.max(0, now - this.lastTime)
    this.lastTime = now
    const remainingTime = Math.max(1, 96 - (now - this.debtStart))
    const desired = remainingTime <= dt ? available : this.shown.length + Math.max(1, Math.ceil((available - this.shown.length) * dt / remainingTime))
    let low = 0
    let high = this.boundaries.length
    while (low < high) {
      const mid = (low + high) >>> 1
      if (this.boundaries[mid]! < desired) low = mid + 1
      else high = mid
    }
    const end = Math.min(available, this.boundaries[low] ?? available)
    if (end < available) this.frame = this.clock.request(this.tick)
    else { this.lastTime = undefined; this.debtStart = undefined }
    this.emit(this.target.slice(0, end))
  }
}
