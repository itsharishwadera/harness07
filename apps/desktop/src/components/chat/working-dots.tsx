import { cn } from '@/lib/utils'

/** Three dots that rise in turn while a turn works, in the theme's accent. */
export function WorkingDots({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn('working-dots inline-flex shrink-0 items-center gap-0.75 text-primary', className)}>
      <span />
      <span />
      <span />
    </span>
  )
}
