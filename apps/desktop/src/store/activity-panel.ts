import { Codecs, persistentAtom } from '@/lib/persisted'
import { $fileBrowserOpen, setFileBrowserOpen } from '@/store/layout'

/**
 * Claude Code's Activity panel: a fixed right column beside the layout. It and
 * the side panel take turns. The right side belongs to the files toggle (the
 * titlebar's "Hide right sidebar" reads it), so Activity folds that side
 * through the same toggle, and showing it again closes Activity.
 */
export const $activityOpen = persistentAtom<boolean>('harness07.activityPanel.open.v1', false, Codecs.bool)

export function setActivityOpen(open: boolean): void {
  if (open && $fileBrowserOpen.get()) {
    setFileBrowserOpen(false)
  }

  $activityOpen.set(open)
}

export const toggleActivity = () => setActivityOpen(!$activityOpen.get())

/** Close Activity whenever the right side is shown again. */
export function watchActivityExclusivity(): () => void {
  return $fileBrowserOpen.listen(open => {
    if (open && $activityOpen.get()) {
      $activityOpen.set(false)
    }
  })
}
