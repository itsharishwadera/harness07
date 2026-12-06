import { useStore } from '@nanostores/react'
import { type ReactNode, useMemo, useState } from 'react'
import { useNavigate } from 'react-router'

import { ConnectionGlyph } from '@/app/chat/sidebar/connection-glyph'
import { useLocalDeviceSwitch } from '@/app/chat/sidebar/local-device-switch'
import { SETTINGS_ROUTE } from '@/app/routes'
import { PixelMascot } from '@/components/brand/pixel-mascot'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import type { DesktopRegistryConnection } from '@/global'
import { useI18n } from '@/i18n'
import { sortConnectionsForDisplay } from '@/lib/connection-display'
import { triggerHaptic } from '@/lib/haptics'
import { Check, ChevronDown, Plus } from '@/lib/icons'
import { cn } from '@/lib/utils'
import { $connectionHealth, type ConnectionHealth, probeConnectionHealth } from '@/store/connection-health'
import { $activeConnectionId, $connectionsRegistry, selectConnection } from '@/store/connections'
import { notifyError } from '@/store/notifications'
import {
  $activeGatewayProfile,
  $newChatProfile,
  $newChatRoute,
  $profiles,
  newSessionInProfile,
  normalizeProfileKey,
  profileLabel,
  requestProfileCreate
} from '@/store/profile'

import { AddSshConnectionDialog } from './add-ssh-dialog'

// Where a new chat runs, Claude Code's "environment": the machine (a registry
// connection: this computer, a remote or Cloud gateway, an SSH host) and the
// profile on it. "Auto" leaves the profile to whatever the window is on.

type ConnectionKind = DesktopRegistryConnection['kind']

const KIND_ORDER: ConnectionKind[] = ['local', 'remote', 'cloud', 'ssh']

const MENU_ITEM = 'gap-2.5 rounded-lg px-2.5 py-2 text-[0.875rem]'
const MENU_LABEL = 'px-2.5 pt-2 pb-1 text-[0.75rem] text-(--ui-text-tertiary)'
const MENU_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'])

interface EnvironmentState {
  activeConnection: DesktopRegistryConnection | undefined
  activeConnectionId: null | string
  activeProfile: string
  auto: boolean
  chosenProfile: string
  connections: DesktopRegistryConnection[]
  profiles: { key: string; label: string }[]
}

function useEnvironment(): EnvironmentState {
  const defaultLabel = useI18n().t.composer.environment.defaultProfile
  const registry = useStore($connectionsRegistry)
  const activeConnectionId = useStore($activeConnectionId)
  const profilesRaw = useStore($profiles)
  const activeProfile = normalizeProfileKey(useStore($activeGatewayProfile))
  const pinned = useStore($newChatProfile)
  const pinnedRoute = useStore($newChatRoute)

  const connections = useMemo(() => sortConnectionsForDisplay(registry?.connections ?? []), [registry?.connections])

  const profiles = useMemo(
    () =>
      [...profilesRaw]
        .sort((a, b) => Number(b.is_default) - Number(a.is_default))
        .map(profile => ({
          key: normalizeProfileKey(profile.name),
          // The stock profile reads as "Default", like an environment name,
          // unless the user gave it one.
          label: profile.is_default && !profile.display_name ? defaultLabel : profileLabel(profile)
        })),
    [defaultLabel, profilesRaw]
  )

  const auto = !pinned && !pinnedRoute
  const chosenProfile = pinned ? normalizeProfileKey(pinned) : activeProfile

  return {
    activeConnection: connections.find(connection => connection.id === activeConnectionId),
    activeConnectionId,
    activeProfile,
    auto,
    chosenProfile,
    connections,
    profiles
  }
}

function profileName(env: EnvironmentState, key: string): string {
  return env.profiles.find(profile => profile.key === key)?.label || key
}

/** The environment's name as the card and the chip show it: its profile. */
export function useEnvironmentLabel(): string {
  const env = useEnvironment()

  return profileName(env, env.chosenProfile)
}

interface EnvironmentMenuProps {
  align?: 'center' | 'end' | 'start'
  children: ReactNode
  disabled?: boolean
  matchTrigger?: boolean
  side?: 'bottom' | 'top'
}

/** Searchable environments: machines by kind, then profiles, then add a connection or a profile. */
export function EnvironmentMenu({ align = 'start', children, disabled, matchTrigger, side = 'bottom' }: EnvironmentMenuProps) {
  const { t } = useI18n()
  const copy = t.composer.environment
  const kindLabels = t.settings.connections
  const navigate = useNavigate()
  const env = useEnvironment()
  const health = useStore($connectionHealth)
  const { dialog: localDeviceDialog, request: requestLocalDevice } = useLocalDeviceSwitch()
  const [query, setQuery] = useState('')
  const [sshOpen, setSshOpen] = useState(false)
  const needle = query.trim().toLowerCase()
  const hit = (...texts: string[]) => !needle || texts.some(text => text.toLowerCase().includes(needle))

  const kindLabel: Record<ConnectionKind, string> = {
    cloud: kindLabels.kindCloud,
    local: kindLabels.kindLocal,
    remote: kindLabels.kindRemote,
    ssh: kindLabels.kindSsh
  }

  // No registry (the Webapp, or nothing registered): this computer is the one place to run.
  const machines = env.connections.length
    ? env.connections
    : [{ id: 'local', kind: 'local' as const, label: copy.thisComputer }]

  const activeMachineId = env.connections.length ? env.activeConnectionId : 'local'

  const chooseMachine = (connection: Pick<DesktopRegistryConnection, 'id' | 'kind' | 'label'>) => {
    if (connection.id === activeMachineId || !env.connections.length) {
      return
    }

    triggerHaptic('selection')

    void (async () => {
      if (connection.kind === 'local' && !(await requestLocalDevice({ connectionId: connection.id, label: connection.label }))) {
        return
      }

      await selectConnection(connection.id).catch(error =>
        notifyError(error, t.profiles.switchConnectionFailed(connection.label))
      )
    })()
  }

  const chooseAuto = () => {
    $newChatProfile.set(null)
    $newChatRoute.set(null)
  }

  const shownProfiles = env.profiles.filter(profile => hit(profile.label, profile.key))
  const showAuto = hit(copy.auto, profileName(env, env.activeProfile))

  return (
    <>
      <DropdownMenu
        onOpenChange={open => {
          if (!open) {
            setQuery('')

            return
          }

          // The machine in use is live by definition; ask the others.
          const bridge = window.hermesDesktop?.connections

          if (bridge) {
            probeConnectionHealth(
              env.connections.filter(c => c.id !== env.activeConnectionId).map(c => c.id),
              id => bridge.test(id)
            )
          }
        }}
      >
        <DropdownMenuTrigger asChild disabled={disabled}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={align}
          className={cn(
            'max-w-[calc(100vw-2rem)] rounded-xl p-1.5 shadow-[0_8px_30px_rgba(0,0,0,0.08),0_1px_3px_rgba(0,0,0,0.06)]',
            matchTrigger ? 'w-(--radix-dropdown-menu-trigger-width) min-w-72' : 'w-80'
          )}
          collisionPadding={8}
          side={side}
          sideOffset={6}
        >
          <input
            autoFocus
            className="mb-1 h-9 w-full rounded-lg bg-transparent px-2.5 text-[0.875rem] text-foreground outline-none placeholder:text-(--ui-text-tertiary)"
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => {
              if (!MENU_KEYS.has(event.key)) {
                event.stopPropagation()
              }
            }}
            placeholder={copy.search}
            value={query}
          />
          <DropdownMenuSeparator className="-mx-1.5" />
          <div className="dt-portal-scrollbar max-h-[min(24rem,max(5rem,calc(var(--radix-dropdown-menu-content-available-height)-13rem)))] overflow-y-auto">
            {KIND_ORDER.map(kind => {
              const group = machines.filter(m => m.kind === kind && hit(m.label, kindLabel[kind]))

              if (!group.length) {
                return null
              }

              return (
                <div key={kind} role="group">
                  <p className={MENU_LABEL}>{kindLabel[kind]}</p>
                  {group.map(machine => (
                    <DropdownMenuItem className={MENU_ITEM} key={machine.id} onSelect={() => chooseMachine(machine)}>
                      <ConnectionGlyph className="shrink-0 text-(--ui-text-secondary)" connection={machine} />
                      <span className="min-w-0 flex-1 truncate">
                        {machine.kind === 'local' ? copy.thisComputer : machine.label}
                      </span>
                      {env.connections.length > 0 && (
                        <HealthDot
                          labels={copy.health}
                          state={machine.id === activeMachineId ? 'online' : health[machine.id]?.state}
                        />
                      )}
                      {machine.id === activeMachineId && <Check className="size-4 shrink-0 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </div>
              )
            })}

            {(showAuto || shownProfiles.length > 0) && (
              <div role="group">
                <DropdownMenuSeparator />
                <p className={MENU_LABEL}>{copy.profiles}</p>
                {showAuto && (
                  <DropdownMenuItem className={cn(MENU_ITEM, 'items-start')} onSelect={chooseAuto}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{copy.auto}</span>
                      <span className="block truncate text-[0.75rem] text-(--ui-text-tertiary)">
                        {copy.willUse(profileName(env, env.activeProfile))}
                      </span>
                    </span>
                    {env.auto && <Check className="mt-0.5 size-4 shrink-0 text-primary" />}
                  </DropdownMenuItem>
                )}
                {shownProfiles.map(profile => (
                  <DropdownMenuItem
                    className={MENU_ITEM}
                    key={profile.key}
                    onSelect={() => newSessionInProfile(profile.key)}
                  >
                    <span className="min-w-0 flex-1 truncate">{profile.label}</span>
                    {!env.auto && profile.key === env.chosenProfile && <Check className="size-4 shrink-0 text-primary" />}
                  </DropdownMenuItem>
                ))}
              </div>
            )}
          </div>
          <DropdownMenuSeparator className="-mx-1.5" />
          <DropdownMenuItem className={MENU_ITEM} onSelect={() => setSshOpen(true)}>
            <Plus className="size-4 shrink-0" />
            {copy.ssh.add}
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=gateway`)}>
            <Plus className="size-4 shrink-0" />
            {copy.addConnection}
          </DropdownMenuItem>
          <DropdownMenuItem className={MENU_ITEM} onSelect={requestProfileCreate}>
            <Plus className="size-4 shrink-0" />
            {t.profiles.newProfile}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {localDeviceDialog}
      <AddSshConnectionDialog onOpenChange={setSshOpen} open={sshOpen} />
    </>
  )
}

/** The machine a chat runs on, for the card's secondary line. */
const HEALTH_DOT: Record<ConnectionHealth, string> = {
  checking: 'bg-amber-400 animate-pulse',
  offline: 'bg-(--ui-text-quaternary)',
  online: 'bg-emerald-500'
}

/** Whether a machine answered its last probe; nothing until it was asked. */
function HealthDot({ labels, state }: { labels: Record<ConnectionHealth, string>; state?: ConnectionHealth }) {
  if (!state) {
    return null
  }

  return (
    <span
      aria-label={labels[state]}
      className={cn('size-2 shrink-0 rounded-full', HEALTH_DOT[state])}
      data-health={state}
      role="img"
    />
  )
}

function useMachineLabel(): string {
  const copy = useI18n().t.composer.environment
  const env = useEnvironment()
  const machine = env.activeConnection

  return !machine || machine.kind === 'local' ? copy.thisComputer : machine.label
}

/**
 * The empty chat's start card: the environment this chat will run in, and a
 * way to choose another before the first message.
 */
export function NewSessionStart() {
  const copy = useI18n().t.composer.environment
  const env = useEnvironment()
  const name = profileName(env, env.chosenProfile)
  const machine = useMachineLabel()
  const kind = env.activeConnection?.kind ?? 'local'

  return (
    <div className="flex w-80 max-w-[calc(100%-2rem)] flex-col items-center gap-5">
      <PixelMascot className="h-14 w-auto" />
    <div
      className="pointer-events-auto w-full rounded-xl border border-(--ui-stroke-primary) bg-(--ui-chat-surface-background) text-[0.9375rem] shadow-[0_1px_2px_rgba(0,0,0,0.04)]"
      data-slot="new-session-start"
    >
      <div className="flex h-11 items-center gap-2.5 px-3.5 text-foreground">
        <ConnectionGlyph className="shrink-0 text-(--ui-text-secondary)" connection={{ kind }} />
        <span className="min-w-0 truncate">{name}</span>
        <span className="min-w-0 flex-1 truncate text-[0.8125rem] text-(--ui-text-tertiary)">{machine}</span>
        <Check className="size-4 shrink-0" />
      </div>
      <div className="border-t border-(--ui-stroke-primary) p-1">
        <EnvironmentMenu matchTrigger>
          <button
            className="flex h-9 w-full items-center gap-1 rounded-lg px-2.5 text-left text-foreground transition-colors hover:bg-(--ui-control-hover-background) data-[state=open]:bg-(--ui-control-hover-background)"
            type="button"
          >
            {copy.choose}
            <ChevronDown className="size-3.5 text-(--ui-text-tertiary)" />
          </button>
        </EnvironmentMenu>
      </div>
    </div>
    </div>
  )
}

/** Glyph for the machine the chat runs on, for the chip under the composer. */
export function EnvironmentGlyph({ className }: { className?: string }) {
  const kind = useEnvironment().activeConnection?.kind ?? 'local'

  return <ConnectionGlyph className={className} connection={{ kind }} />
}
