import { useStore } from '@nanostores/react'
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router'

import { SETTINGS_ROUTE } from '@/app/routes'
import { Button } from '@/components/ui/button'
import { Codicon } from '@/components/ui/codicon'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tip } from '@/components/ui/tooltip'
import { useI18n } from '@/i18n'
import {
  Clipboard,
  FolderOpen,
  type IconComponent,
  ImageIcon,
  Link,
  MessageSquareText,
  Paperclip,
  Plug,
  Slash
} from '@/lib/icons'
import { formatCombo } from '@/lib/keybinds/combo'
import { cn } from '@/lib/utils'
import { $bindings, bindingsFor } from '@/store/keybinds'

import { useComposerAttachmentProviders } from './contrib'
import { GHOST_ICON_BTN } from './controls'
import type { ChatBarState } from './types'

const SNIPPET_KEYS = ['codeReview', 'implementationPlan', 'explainThis']

export function ContextMenu({
  state,
  onInsertText,
  onOpenUrlDialog,
  onPasteClipboardImage,
  onPickFiles,
  onPickFolders,
  onPickImages,
  onSlashCommands
}: ContextMenuProps) {
  const { t } = useI18n()
  const c = t.composer
  const attachCombo = bindingsFor('composer.attachFiles', useStore($bindings))[0]
  // Prompt snippets used to be a Radix submenu. That submenu didn't open
  // reliably when the parent menu was positioned at the bottom of the
  // window (composer "+" anchor), so we promoted it to a real Dialog —
  // easier to grow with search / descriptions, and no positioning math.
  const [snippetsOpen, setSnippetsOpen] = useState(false)
  // `composer.attachments` contributions — plugin/core-registered rows that
  // extend this menu through the same registry as every other surface.
  const attachmentProviders = useComposerAttachmentProviders()
  const navigate = useNavigate()
  // Slash commands types "/" into the prompt once the menu has closed, the way a typed slash
  // opens the list; focus goes to the prompt, not back to the "+".
  const slashPending = useRef(false)

  return (
    <>
      <DropdownMenu>
        <Tip label={state.tools.label} placement="control">
          <DropdownMenuTrigger asChild>
            <Button
              aria-label={state.tools.label}
              className={cn(
                GHOST_ICON_BTN,
                'data-[state=open]:bg-(--chrome-action-hover) data-[state=open]:text-foreground'
              )}
              disabled={!state.tools.enabled}
              size="icon"
              type="button"
              variant="ghost"
            >
              <Codicon name="add" size="0.875rem" />
            </Button>
          </DropdownMenuTrigger>
        </Tip>
        <DropdownMenuContent
          align="start"
          className="w-60"
          onCloseAutoFocus={event => {
            if (slashPending.current) {
              slashPending.current = false
              event.preventDefault()
              onSlashCommands()
            }
          }}
          side="top"
          sideOffset={6}
        >
          {/* Claude Code's three: attach, the slash palette, plugins; the rest under More. */}
          <ContextMenuItem
            disabled={!onPickFiles}
            icon={Paperclip}
            onSelect={onPickFiles}
            shortcut={attachCombo && formatCombo(attachCombo)}
          >
            {c.addFilesOrPhotos}
          </ContextMenuItem>
          <ContextMenuItem icon={Slash} onSelect={() => (slashPending.current = true)}>
            {c.slashCommands}
          </ContextMenuItem>
          <ContextMenuItem icon={Plug} onSelect={() => navigate(`${SETTINGS_ROUTE}?tab=plugins`)}>
            {c.pluginsItem}
          </ContextMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Codicon name="ellipsis" size="0.875rem" />
              <span>{c.moreAttach}</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-56">
              <ContextMenuItem disabled={!onPickFolders} icon={FolderOpen} onSelect={onPickFolders}>
                {c.folder}
              </ContextMenuItem>
              <ContextMenuItem disabled={!onPickImages} icon={ImageIcon} onSelect={onPickImages}>
                {c.images}
              </ContextMenuItem>
              <ContextMenuItem
                disabled={!onPasteClipboardImage}
                icon={Clipboard}
                onSelect={onPasteClipboardImage ? () => void onPasteClipboardImage() : undefined}
              >
                {c.pasteImage}
              </ContextMenuItem>
              <ContextMenuItem icon={Link} onSelect={onOpenUrlDialog}>
                {c.url}
              </ContextMenuItem>
              <ContextMenuItem icon={MessageSquareText} onSelect={() => setSnippetsOpen(true)}>
                {c.promptSnippets}
              </ContextMenuItem>
              {attachmentProviders.length > 0 && <DropdownMenuSeparator />}
              {attachmentProviders.map(provider => (
                <DropdownMenuItem
                  key={provider.key}
                  onSelect={() => void provider.run({ insertText: onInsertText })}
                >
                  <Codicon name={provider.icon ?? 'plug'} size="0.875rem" />
                  <span>{provider.label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>

      <PromptSnippetsDialog onInsertText={onInsertText} onOpenChange={setSnippetsOpen} open={snippetsOpen} />
    </>
  )
}

function PromptSnippetsDialog({ onInsertText, onOpenChange, open }: PromptSnippetsDialogProps) {
  const { t } = useI18n()
  const c = t.composer

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{c.snippetsTitle}</DialogTitle>
          <DialogDescription>{c.snippetsDesc}</DialogDescription>
        </DialogHeader>
        <ul className="grid gap-1">
          {SNIPPET_KEYS.map(key => {
            const snippet = c.snippets[key]

            return (
              <li key={key}>
                <button
                  className="group/snippet flex w-full cursor-pointer items-start gap-2.5 rounded-md border border-transparent px-2.5 py-2 text-left transition-colors hover:border-(--ui-stroke-tertiary) hover:bg-(--ui-control-hover-background) focus-visible:border-(--ui-stroke-tertiary) focus-visible:bg-(--ui-control-hover-background) focus-visible:outline-hidden"
                  onClick={() => {
                    onInsertText(snippet.text)
                    onOpenChange(false)
                  }}
                  type="button"
                >
                  <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-(--ui-text-tertiary) group-hover/snippet:text-foreground" />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-sm font-medium text-foreground">{snippet.label}</span>
                    <span className="text-[length:var(--conversation-caption-font-size)] text-(--ui-text-tertiary)">
                      {snippet.description}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </DialogContent>
    </Dialog>
  )
}

export function ContextMenuItem({ children, disabled, icon: Icon, onSelect, shortcut }: ContextMenuItemProps) {
  return (
    <DropdownMenuItem disabled={disabled} onSelect={onSelect}>
      <Icon />
      <span>{children}</span>
      {shortcut && <DropdownMenuShortcut>{shortcut}</DropdownMenuShortcut>}
    </DropdownMenuItem>
  )
}

interface ContextMenuItemProps {
  children: string
  disabled?: boolean
  icon: IconComponent
  onSelect?: () => void
  shortcut?: string
}

interface ContextMenuProps {
  onInsertText: (text: string) => void
  onOpenUrlDialog: () => void
  onPasteClipboardImage?: (opts?: { silent?: boolean }) => Promise<boolean> | void
  onPickFiles?: () => void
  onPickFolders?: () => void
  onPickImages?: () => void
  /** Type "/" into the prompt and open the command list. */
  onSlashCommands: () => void
  state: ChatBarState
}

interface PromptSnippetsDialogProps {
  onInsertText: (text: string) => void
  onOpenChange: (open: boolean) => void
  open: boolean
}
