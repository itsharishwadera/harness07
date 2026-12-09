import { Codicon } from '@/components/ui/codicon'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { closeCommandPalette, PALETTE_TYPES, type PaletteType } from '@/store/command-palette'

// Claude Code's search palette, as measured at 1400×850: a 672×575 card with a
// 20px radius, 138px from the top, centred. Narrow windows drop it under the
// titlebar band the way the other floating HUDs do.
export const PALETTE_POSITION =
  'fixed left-1/2 top-[8.625rem] -translate-x-1/2 max-[44rem]:top-[calc(var(--titlebar-height,44px)+0.375rem)]'

export const PALETTE_SURFACE =
  'flex h-[min(35.9375rem,calc(100vh-10rem))] w-[min(42rem,calc(100vw-2rem))] flex-col rounded-[1.25rem] border border-(--stroke-nous) bg-(--ui-chat-bubble-background) shadow-nous [-webkit-app-region:no-drag]'

const SELECTED_FILL = 'bg-[color-mix(in_srgb,var(--dt-foreground)_10%,transparent)]'

/** Group labels: 12px, sentence case, the foreground at 60%. */
export const PALETTE_HEADING =
  'px-0 **:[[cmdk-group-heading]]:static **:[[cmdk-group-heading]]:bg-transparent **:[[cmdk-group-heading]]:px-3 **:[[cmdk-group-heading]]:pt-3 **:[[cmdk-group-heading]]:pb-1.5 **:[[cmdk-group-heading]]:text-xs **:[[cmdk-group-heading]]:font-medium **:[[cmdk-group-heading]]:text-[color-mix(in_srgb,var(--dt-foreground)_60%,transparent)]'

/** Result rows: 36px, radius 8, a 10% fill under the highlight. */
export const PALETTE_ROW =
  'h-9 gap-2.5 rounded-[0.5rem] px-3 py-0 text-[0.875rem] leading-5 data-[selected=true]:bg-[color-mix(in_srgb,var(--dt-foreground)_10%,transparent)]'

export function PaletteCloseButton() {
  const { t } = useI18n()

  return (
    <button
      aria-label={t.commandCenter.paletteClose}
      className="grid size-7 shrink-0 place-items-center rounded-[0.5rem] text-(--ui-text-tertiary) hover:bg-(--ui-control-hover-background) hover:text-foreground"
      onClick={closeCommandPalette}
      type="button"
    >
      <Codicon name="close" size="1rem" />
    </button>
  )
}

/** All / Sessions / Artifacts / … — Claude Code's type tabs. ←/→ in the field
 *  step through them; a click keeps the field focused. */
export function PaletteTypeTabs({ onChange, value }: { onChange: (type: PaletteType) => void; value: PaletteType }) {
  const copy = useI18n().t.commandCenter.paletteTypes

  return (
    <div aria-label={copy.label} className="flex shrink-0 flex-wrap gap-1 px-3 pt-1 pb-2" role="tablist">
      {PALETTE_TYPES.map(type => (
        <button
          aria-selected={type === value}
          className={cn(
            'h-7 rounded-[0.5rem] px-2.5 text-[0.8125rem] leading-4 text-(--ui-text-secondary) transition-colors hover:bg-(--ui-control-hover-background) hover:text-foreground',
            type === value && cn(SELECTED_FILL, 'text-foreground')
          )}
          key={type}
          onClick={() => onChange(type)}
          onMouseDown={event => event.preventDefault()}
          role="tab"
          type="button"
        >
          {copy[type]}
        </button>
      ))}
    </div>
  )
}

/** The next or previous type, wrapping at the ends. */
export function stepPaletteType(type: PaletteType, step: -1 | 1): PaletteType {
  const index = PALETTE_TYPES.indexOf(type)

  return PALETTE_TYPES[(index + step + PALETTE_TYPES.length) % PALETTE_TYPES.length]
}

interface PaletteHint {
  keys: string[]
  label: string
}

/** Key hints along the bottom edge: 12px keys with a 1px border, radius 4. */
export function PaletteFooter({ hints }: { hints: PaletteHint[] }) {
  return (
    <div className="flex h-10 shrink-0 items-center gap-4 border-t border-(--ui-stroke-tertiary) px-4 text-xs text-(--ui-text-tertiary)">
      {hints.map(hint => (
        <span className="flex items-center gap-1.5" key={hint.label}>
          {hint.keys.map(key => (
            <kbd
              className="inline-flex h-5 min-w-5 items-center justify-center rounded-[0.25rem] border border-(--ui-stroke-secondary) px-1 font-sans text-xs leading-none"
              key={key}
            >
              {key}
            </kbd>
          ))}
          {hint.label}
        </span>
      ))}
    </div>
  )
}
