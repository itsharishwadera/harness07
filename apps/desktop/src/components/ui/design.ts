// harness07's one look, taken from the account usage popover. Every surface,
// card, row and label in the app paints through these so the whole app reads
// the same; menus add their own row shapes in `menu.ts` on top of them.
// Class strings stay literal so Tailwind can see them.

/** The four text sizes. Nothing else: meta and section headers, secondary lines, body, titles. */
export const textMeta = 'text-[0.6875rem]'
export const textSecondary = 'text-xs'
export const textBody = 'text-[0.8125rem]'
export const textTitle = 'text-[0.9375rem]'

/** The lift every floating or card surface shares. */
export const surfaceShadowClass =
  'shadow-[0_8px_30px_rgba(0,0,0,0.08),0_1px_3px_rgba(0,0,0,0.06)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35),0_1px_3px_rgba(0,0,0,0.25)]'

/** A card: the usage popover's panel, laid on the page. */
export const cardClass =
  'rounded-xl border border-(--ui-stroke-secondary) bg-[color-mix(in_srgb,var(--ui-bg-elevated)_96%,transparent)] text-[0.8125rem] text-foreground'

/** A group inside a card, split from the one above by a hairline. */
export const cardSectionClass = 'border-t border-border/60 pt-3'

/** Small, uppercase, muted: names a group of rows. */
export const sectionHeaderClass = 'text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase'

/** A muted line under rows: a footnote, a tip, an empty state. */
export const hintClass = 'text-[0.6875rem] text-muted-foreground'

/** Label left, meta right. */
export const rowClass = 'flex min-w-0 items-baseline justify-between gap-3 py-1.5'
export const rowMetaClass = 'shrink-0 text-xs text-muted-foreground tabular-nums'
