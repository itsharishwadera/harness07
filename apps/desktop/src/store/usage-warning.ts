import { persistentAtom } from '@/lib/persisted'

/** The usage warning the user closed, keyed by its window and reset time: it
 *  stays closed until that window resets, then a fresh one can show. */
export const $dismissedUsageWarning = persistentAtom<string>('hermes:usage-warning-dismissed', '')

export const dismissUsageWarning = (key: string) => $dismissedUsageWarning.set(key)
