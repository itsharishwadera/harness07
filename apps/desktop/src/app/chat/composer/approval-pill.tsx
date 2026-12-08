import { useStore } from '@nanostores/react'
import { useCallback } from 'react'

import { useApprovalModeStatusbarItem } from '@/app/shell/approval-mode-menu'
import { selectShortcutItem } from '@/components/ui/actions-menu'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { requestGatewayForActiveRoute } from '@/store/active-route-request'
import type { ApprovalModeRequester } from '@/store/approval-mode'
import { $gateway } from '@/store/gateway'
import { $activeGatewayProfile } from '@/store/profile'
import { $gatewayState } from '@/store/session'

/**
 * How much the agent may do without asking (Claude Code's "Auto" chip): the
 * profile's approval mode, under the composer where the run is set up. The
 * same item and menu the status bar carried.
 */
export function ApprovalPill({ className, disabled }: { className: string; disabled: boolean }) {
  const profile = useStore($activeGatewayProfile)
  const gatewayState = useStore($gatewayState)
  const socket = useStore($gateway)

  const request = useCallback<ApprovalModeRequester>(
    (method, params) => requestGatewayForActiveRoute(profile, method, params),
    [profile]
  )

  const item = useApprovalModeStatusbarItem(profile, request, gatewayState, socket)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          aria-label={item.title}
          className={cn(className, item.className)}
          data-testid="approval-pill"
          type="button"
        >
          <span className="truncate">{item.label}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className={item.menuClassName}
        onKeyDown={selectShortcutItem}
        side="top"
        sideOffset={6}
      >
        {typeof item.menuContent === 'function' ? item.menuContent(() => undefined) : item.menuContent}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
