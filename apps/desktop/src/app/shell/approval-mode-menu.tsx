import { useStore } from '@nanostores/react'
import { computed } from 'nanostores'
import { useEffect, useMemo } from 'react'

import type { StatusbarItem } from '@/app/shell/statusbar-controls'
import { findGroup, findGroupOfPane } from '@/components/pane-shell/tree/model'
import {
  $activeTreeGroup,
  $collapsedTreeSides,
  $dismissedPanes,
  $hiddenTreePanes,
  $layoutTree,
  isPaneVisible
} from '@/components/pane-shell/tree/store'
import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger
} from '@/components/ui/dropdown-menu'
import { $registryVersion, registry } from '@/contrib/registry'
import type { PluginWorkspaceOptions } from '@/contrib/types'
import { useI18n } from '@/i18n'
import { Zap, ZapFilled } from '@/lib/icons'
import { setPlanModeEnabled } from '@/lib/plan-session'
import {
  $approvalModes,
  type ApprovalMode,
  type ApprovalModeRequester,
  setApprovalModeForProfile,
  syncApprovalModeForProfile
} from '@/store/approval-mode'
import { $planModeActive } from '@/store/session'
import { $lastApprovalContentPane, isApprovalContentPane } from '@/store/session-focus'

/** The chip's choices: the profile's approval modes plus the session's Plan mode. */
type MenuMode = ApprovalMode | 'plan'

const declaresPerProfileApprovals = (paneId: string): boolean =>
  (registry.getArea('panes').find(c => c.id === paneId)?.data as Partial<PluginWorkspaceOptions> | undefined)
    ?.approvalScope === 'per-profile'

// A workspace that declares `approvalScope: 'per-profile'` (a group room) runs several
// independently gated profiles, so the ambient profile's mode neither describes nor controls it.
const $showsPerProfileWorkspace = computed(
  [
    $activeTreeGroup,
    $layoutTree,
    $lastApprovalContentPane,
    $dismissedPanes,
    $hiddenTreePanes,
    $collapsedTreeSides,
    $registryVersion
  ],
  (groupId, tree, remembered) => {
    const active = tree && groupId ? findGroup(tree, groupId)?.active : undefined
    const visible = (paneId?: null | string) => (paneId && isPaneVisible(paneId) ? paneId : undefined)

    // A preview fronting the remembered pane's group covers it without leaving it.
    const covered = (paneId: null | string) => {
      if (!paneId || !tree || $hiddenTreePanes.get().has(paneId) || $dismissedPanes.get().has(paneId)) {
        return undefined
      }

      const front = findGroupOfPane(tree, paneId)?.active

      return front && !isApprovalContentPane(front) && visible(front) ? paneId : undefined
    }

    const content =
      (isApprovalContentPane(active) && visible(active)) ||
      visible(remembered) ||
      covered(remembered) ||
      visible(tree ? findGroupOfPane(tree, 'workspace')?.active : undefined)

    return Boolean(content && declaresPerProfileApprovals(content))
  }
)

export function useApprovalModeStatusbarItem(
  profile: string,
  requestGateway: ApprovalModeRequester,
  gatewayState: string,
  // Identity of the route the profile is served on (the active socket): a
  // move between gateways that serve the same profile name re-reads the mode.
  routeIdentity?: unknown
): StatusbarItem {
  const { t } = useI18n()
  const copy = t.shell.approvalMode
  const modes = useStore($approvalModes)
  const mode = modes[profile.trim() || 'default'] ?? 'smart'
  const planActive = useStore($planModeActive)
  const hasProfileTarget = !useStore($showsPerProfileWorkspace)

  const labels = useMemo<Record<MenuMode, string>>(
    () => ({ manual: copy.manual, smart: copy.smart, off: copy.off, plan: copy.plan }),
    [copy.manual, copy.off, copy.plan, copy.smart]
  )

  const descriptions = useMemo<Record<MenuMode, string>>(
    () => ({
      manual: copy.manualDescription,
      smart: copy.smartDescription,
      off: copy.offDescription,
      plan: copy.planDescription
    }),
    [copy.manualDescription, copy.offDescription, copy.planDescription, copy.smartDescription]
  )

  // Claude Code's three: Auto (smart), Accept edits (manual: file edits never prompt, risky commands
  // do) and Plan, a per-session read-only mode on top of the profile's approval mode. Leaving Plan
  // through another row is how the user approves the plan.
  const selectMode = (value: MenuMode) => {
    if (value === 'plan') {
      void setPlanModeEnabled(true).catch(() => undefined)

      return
    }

    if (planActive) {
      void setPlanModeEnabled(false).catch(() => undefined)
    }

    void setApprovalModeForProfile(requestGateway, profile, value).catch(() => undefined)
  }

  const shown: MenuMode = planActive ? 'plan' : mode

  useEffect(() => {
    // The shell (and this chip) mount before the gateway socket opens at
    // boot, and a sync issued that early rejects with "Hermes gateway
    // unavailable" — the swallow below then leaves the chip on its
    // optimistic 'smart' default until some later session event reconciles
    // it. Gate on the open socket and re-run when it opens (or a reconnect
    // lands), the same way useStatusSnapshot does.
    if (gatewayState !== 'open') {
      return
    }

    void syncApprovalModeForProfile(requestGateway, profile).catch(() => undefined)
  }, [gatewayState, profile, requestGateway, routeIdentity])

  if (!hasProfileTarget) {
    return {
      icon: <Zap className="size-3.5 opacity-70" />,
      id: 'approval-mode',
      label: copy.perProfile,
      menuAlign: 'end',
      menuClassName: 'w-72 p-1',
      menuContent: <DropdownMenuLabel className="font-normal tracking-normal whitespace-normal normal-case">{copy.perProfileDescription}</DropdownMenuLabel>,
      title: copy.perProfileDescription,
      variant: 'menu'
    }
  }

  const modeRow = (value: MenuMode, shortcut?: string) => (
    <DropdownMenuRadioItem
      className="group/mode items-start py-1 pl-2.5"
      data-menu-shortcut={shortcut}
      key={value}
      value={value}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.875rem] leading-5 text-foreground">{labels[value]}</span>
        <span className="text-[0.8125rem] leading-[1.0625rem] text-(--ui-text-tertiary)">{descriptions[value]}</span>
      </span>
      {shortcut && (
        <kbd className="mt-0.5 font-sans text-[0.8125rem] leading-[1.0625rem] text-(--ui-text-tertiary) group-data-[state=checked]/mode:hidden">
          {shortcut}
        </kbd>
      )}
    </DropdownMenuRadioItem>
  )

  return {
    className: shown === 'off' ? 'bg-(--chrome-action-hover) text-foreground' : undefined,
    icon: shown === 'off' ? <ZapFilled className="size-3.5" /> : <Zap className="size-3.5 opacity-70" />,
    id: 'approval-mode',
    label: labels[shown],
    menuAlign: 'end',
    menuClassName: 'w-96',
    menuContent: (
      <>
        <DropdownMenuLabel>{copy.title}</DropdownMenuLabel>
        <DropdownMenuRadioGroup onValueChange={value => selectMode(value as MenuMode)} value={shown}>
          {(['smart', 'manual', 'plan'] as const).map((value, index) => modeRow(value, String(index + 1)))}
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="pl-2.5 text-[0.875rem]">{copy.more}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-80">{modeRow('off')}</DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuRadioGroup>
      </>
    ),
    title: copy.ariaLabel(labels[shown]),
    variant: 'menu'
  }
}
