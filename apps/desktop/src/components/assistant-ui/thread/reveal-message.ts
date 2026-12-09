import { TIMELINE_REVEAL_EVENT, type TimelineRevealRequest } from './timeline-data'

/**
 * Ask THIS viewport's list to mount a turn (paging older history in when it has
 * to) and resolve with the mounted message id, or false when it could not.
 * The list owns loading and render budgets (use-timeline-reveal); callers wait
 * for its commit rather than poking the DOM.
 */
export function revealMessage(
  viewport: HTMLElement,
  target: { id: string; rowId?: number },
  signal: AbortSignal
): Promise<string | false> {
  return new Promise<string | false>(resolve => {
    let settled = false

    const finish = (value: string | false) => {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timeout)
      resolve(value)
    }

    const timeout = window.setTimeout(() => finish(false), 15000)
    signal.addEventListener('abort', () => finish(false), { once: true })

    const detail: TimelineRevealRequest = { id: target.id, rowId: target.rowId, signal, complete: finish }

    viewport.dispatchEvent(new CustomEvent(TIMELINE_REVEAL_EVENT, { detail }))
  })
}

/**
 * Ease the viewport so `node` sits 8px under its top (170ms, none under reduced
 * motion). Each frame is reported through `onFrame` so the caller can cancel it.
 */
export function scrollViewportTo(
  viewport: HTMLElement,
  node: HTMLElement,
  signal: AbortSignal,
  onFrame: (frame: number) => void
): void {
  const start = viewport.scrollTop
  const destination = Math.max(0, start + node.getBoundingClientRect().top - viewport.getBoundingClientRect().top - 8)
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 170
  const began = performance.now()

  const step = (now: number) => {
    if (signal.aborted) {
      return
    }

    const progress = duration ? Math.min(1, (now - began) / duration) : 1
    viewport.scrollTop = start + (destination - start) * (1 - (1 - progress) ** 3)

    if (progress < 1) {
      onFrame(requestAnimationFrame(step))
    }
  }

  onFrame(requestAnimationFrame(step))
}
