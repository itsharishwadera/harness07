import { atom, onMount } from 'nanostores'

const MINUTE_MS = 60_000

/** Wall-clock milliseconds, ticking once a minute while anything shows an age
 *  ("5 minutes ago") so the label keeps up without each one running a timer. */
export const $minuteClock = atom(Date.now())

onMount($minuteClock, () => {
  $minuteClock.set(Date.now())
  const id = window.setInterval(() => $minuteClock.set(Date.now()), MINUTE_MS)

  return () => window.clearInterval(id)
})
