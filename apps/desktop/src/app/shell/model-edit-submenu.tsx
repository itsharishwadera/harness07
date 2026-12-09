import { REASONING_EFFORTS } from '@hermes/shared'
import { createContext, useContext } from 'react'

import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSubContent
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { useI18n } from '@/i18n'
import { isThinkingEnabled, reasoningEffortClamp, resolveReasoningEffort } from '@/lib/reasoning-effort'

// Hermes' real reasoning levels live in lib/reasoning-effort; `none` is owned
// by the Thinking toggle, not the radio.

/** Which options rows a mount renders. The composer model menu splits them as
 *  Claude Code's does: levels and Thinking in the Effort submenu, the speed
 *  switches in their own "Fast mode" section. Every other mount shows all. */
export type ModelOptionsPart = 'all' | 'effort' | 'speed'

export const ModelOptionsPartContext = createContext<ModelOptionsPart>('all')

/** How "fast" is achieved for a given model — two different mechanisms:
 *  - `param`: the Anthropic/OpenAI `speed=fast` request parameter.
 *  - `variant`: a separate `…-fast` sibling model selected via the model field.
 */
export type FastControl =
  | { kind: 'none' }
  | { kind: 'param'; on: boolean; canEnable?: boolean }
  | { kind: 'variant'; baseId: string; fastId: string; on: boolean }

/** OpenAI Daybreak: one profile-wide switch the owning surface writes (`agent.daybreak`). */
export interface DaybreakControl {
  on: boolean
  set: (on: boolean) => void
}

/** Resolve the fast mechanism for a model: prefer the speed=fast parameter
 *  when the backend supports it, else fall back to a `…-fast` sibling model. */
export function resolveFastControl(
  model: string,
  providerModels: readonly string[],
  paramSupported: boolean,
  currentFastMode: boolean
): FastControl {
  if (paramSupported) {
    return { kind: 'param', on: currentFastMode }
  }

  if (/-fast$/i.test(model)) {
    const baseId = model.replace(/-fast$/i, '')

    // Only a toggle if there's a base to switch back to; otherwise it's a
    // standalone fast model with no "off" state.
    return providerModels.includes(baseId) ? { kind: 'variant', baseId, fastId: model, on: true } : { kind: 'none' }
  }

  const fastId = `${model}-fast`

  if (providerModels.includes(fastId)) {
    return { kind: 'variant', baseId: model, fastId, on: false }
  }

  // Fast isn't natively offered here, but if the session still has the speed
  // param on (carried over from a previous model), expose the toggle so it can
  // be turned off rather than stranded.
  if (currentFastMode) {
    return { kind: 'param', on: true, canEnable: false }
  }

  return { kind: 'none' }
}

interface ModelEditSubmenuProps {
  /** Whether this model can turn thinking off. False on reasoning-mandatory
   *  routes, whose upstream rejects a disable — the toggle is hidden rather
   *  than offered as a control that silently does nothing. */
  canDisableReasoning?: boolean
  /** Present only on models this account's Codex catalog lists for Daybreak. */
  daybreak?: DaybreakControl
  /** The profile's configured default effort — what an unset row inherits.
   *  Passed in (not read from a store) so this submenu stays pure. */
  defaultEffort: string
  /** This row's effective reasoning effort (live for the active model, else its
   *  preset) — the submenu shows and edits from this, never the raw session. */
  effort: string
  /** Gateway-reported level the route actually sends for `effort` (active row
   *  only; '' = unknown). A clamped pick is spelled out on its radio row. */
  effortWire?: string
  /** How fast mode is offered for this model (param toggle vs. variant swap). */
  fastControl: FastControl
  serviceTier?: string
  ultrafastSupported?: boolean
  /** Whether this row's model is the active one. */
  isActive: boolean
  /** This row's model id. */
  model: string
  /** Switch to a specific model id (used to swap base ⇄ -fast variant). */
  onSelectModel: (model: string) => Promise<boolean | void> | void
  /** Report an option change. This submenu is PURE: it never writes to a
   *  session, a preset store, or the gateway itself — the owning surface's
   *  controller decides what an edit means. That's what lets the same submenu
   *  drive a live chat session and a detached per-task override. */
  onSetOptions: (patch: { effort?: string; fast?: boolean; serviceTier?: string }) => void
  /** This row's provider slug. */
  provider: string
  /** Whether this model supports reasoning effort. */
  reasoning: boolean
}

export function ModelEditSubmenu(props: ModelEditSubmenuProps) {
  // The panel mounts one of these per model row; only the hovered row's
  // submenu is ever open. Keep this wrapper hook-free and render the body as
  // a CHILD of SubContent so Radix's Presence gate leaves it unrendered until
  // the sub actually opens — eagerly running the body's hooks/JSX for every
  // row made opening the menu itself lag on large catalogs.
  return (
    <DropdownMenuSubContent className="w-80" sideOffset={4}>
      <ModelOptionsContent {...props} />
    </DropdownMenuSubContent>
  )
}

/** The options rows themselves, container-free: the catalog mounts them in a
 *  per-row submenu, the composer's reasoning pill in its own top-level menu. */
export function ModelOptionsContent({
  canDisableReasoning,
  daybreak,
  defaultEffort,
  effort,
  effortWire,
  fastControl,
  serviceTier,
  ultrafastSupported = false,
  isActive,
  onSelectModel,
  onSetOptions,
  reasoning
}: ModelEditSubmenuProps) {
  const { t } = useI18n()
  const copy = t.shell.modelOptions
  const part = useContext(ModelOptionsPartContext)

  const effortValue = resolveReasoningEffort(effort, defaultEffort)
  const clamp = reasoningEffortClamp(effortValue, effortWire)
  const thinkingOn = isThinkingEnabled(effort, defaultEffort)
  const showThinkingToggle = reasoning && canDisableReasoning !== false

  const setFast = (enabled: boolean) => {
    if (fastControl.kind === 'variant') {
      // Fast is a separate model id. Report the choice so the controller can
      // record it against the base model, and only swap models now if this is
      // the active row — inactive edits stay preference-only.
      onSetOptions({ fast: enabled })

      if (isActive) {
        void onSelectModel(enabled ? fastControl.fastId : fastControl.baseId)
      }

      return
    }

    if (fastControl.kind === 'param') {
      onSetOptions({ fast: enabled })
    }
  }

  const hasFast = fastControl.kind !== 'none'
  const unsupportedSpeed = fastControl.kind === 'param' && fastControl.canEnable === false
  const ultrafastOn = ultrafastSupported && serviceTier === 'ultrafast'

  const fastOn =
    fastControl.kind === 'none'
      ? false
      : fastControl.kind === 'variant'
        ? fastControl.on
        : fastControl.on && serviceTier !== 'ultrafast'

  const showSpeed = part !== 'effort'
  const hasSpeed = unsupportedSpeed || hasFast || ultrafastSupported
  const speedRows = showSpeed && hasSpeed

  if (part === 'speed') {
    // The model menu's own section: nothing at all when the model has no speed
    // control, so the section (and its divider) disappears.
    return speedRows ? (
      <>
        <DropdownMenuLabel className="font-normal text-(--ui-text-tertiary)">{copy.fastMode}</DropdownMenuLabel>
        <SpeedRows
          copy={copy}
          fastLabel={copy.enableFast}
          fastOn={fastOn}
          hasFast={hasFast}
          onSetOptions={onSetOptions}
          setFast={setFast}
          ultrafastOn={ultrafastOn}
          ultrafastSupported={ultrafastSupported}
          unsupportedSpeed={unsupportedSpeed}
        />
      </>
    ) : null
  }

  const hasSwitches = showThinkingToggle || speedRows || Boolean(daybreak)
  const defaultLevel = resolveReasoningEffort('', defaultEffort)

  return !(showSpeed && (hasFast || ultrafastSupported)) && !daybreak && !reasoning ? (
    <div className="px-2.5 py-3 text-xs text-(--ui-text-tertiary)">{copy.noOptions}</div>
  ) : (
    <>
      {reasoning ? (
        <>
          <DropdownMenuLabel className="pb-2 font-normal whitespace-normal">{copy.effortHint}</DropdownMenuLabel>
          <DropdownMenuRadioGroup onValueChange={value => onSetOptions({ effort: value })} value={effortValue}>
            {REASONING_EFFORTS.map(value => (
              <DropdownMenuRadioItem key={value} onSelect={event => event.preventDefault()} value={value}>
                {clamp?.effort === value ? `${copy[value]} (${copy.sendsOnRoute(copy[clamp.wire])})` : copy[value]}
                {value === defaultLevel ? (
                  <span className="text-(--ui-text-tertiary)" data-testid="effort-default-tag">
                    {copy.defaultEffort}
                  </span>
                ) : null}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          {hasSwitches ? <DropdownMenuSeparator /> : null}
        </>
      ) : null}
      {showThinkingToggle ? (
        <DropdownMenuItem onSelect={event => event.preventDefault()}>
          {copy.thinking}
          <Switch
            checked={thinkingOn}
            className="ml-auto"
            onCheckedChange={checked => onSetOptions({ effort: checked ? effortValue || defaultEffort : 'none' })}
            size="xs"
          />
        </DropdownMenuItem>
      ) : null}
      {speedRows ? (
        <SpeedRows
          copy={copy}
          fastLabel={copy.fast}
          fastOn={fastOn}
          hasFast={hasFast}
          onSetOptions={onSetOptions}
          setFast={setFast}
          ultrafastOn={ultrafastOn}
          ultrafastSupported={ultrafastSupported}
          unsupportedSpeed={unsupportedSpeed}
        />
      ) : null}
      {daybreak ? (
        <DropdownMenuItem onSelect={event => event.preventDefault()}>
          {copy.daybreak}
          <Switch
            aria-label={copy.daybreak}
            checked={daybreak.on}
            className="ml-auto"
            onCheckedChange={daybreak.set}
            size="xs"
          />
        </DropdownMenuItem>
      ) : null}
    </>
  )
}

interface SpeedRowsProps {
  copy: ReturnType<typeof useI18n>['t']['shell']['modelOptions']
  fastLabel: string
  fastOn: boolean
  hasFast: boolean
  onSetOptions: ModelEditSubmenuProps['onSetOptions']
  setFast: (enabled: boolean) => void
  ultrafastOn: boolean
  ultrafastSupported: boolean
  unsupportedSpeed: boolean
}

function SpeedRows({
  copy,
  fastLabel,
  fastOn,
  hasFast,
  onSetOptions,
  setFast,
  ultrafastOn,
  ultrafastSupported,
  unsupportedSpeed
}: SpeedRowsProps) {
  return (
    <>
      {unsupportedSpeed ? (
        <DropdownMenuItem
          onSelect={event => {
            event.preventDefault()
            onSetOptions({ serviceTier: 'normal' })
          }}
        >
          {copy.useStandardSpeed}
        </DropdownMenuItem>
      ) : hasFast ? (
        <DropdownMenuItem onSelect={event => event.preventDefault()}>
          {fastLabel}
          <Switch aria-label={fastLabel} checked={fastOn} className="ml-auto" onCheckedChange={setFast} size="xs" />
        </DropdownMenuItem>
      ) : null}
      {ultrafastSupported ? (
        <DropdownMenuItem onSelect={event => event.preventDefault()}>
          {copy.ultrafast}
          <Switch
            aria-label={copy.ultrafast}
            checked={ultrafastOn}
            className="ml-auto"
            onCheckedChange={checked => onSetOptions({ serviceTier: checked ? 'ultrafast' : 'normal' })}
            size="xs"
          />
        </DropdownMenuItem>
      ) : null}
    </>
  )
}
