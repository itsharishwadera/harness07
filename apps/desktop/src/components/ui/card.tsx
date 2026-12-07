import type * as React from 'react'

import {
  cardClass,
  cardSectionClass,
  hintClass,
  rowClass,
  rowMetaClass,
  sectionHeaderClass,
  surfaceShadowClass
} from '@/components/ui/design'
import { cn } from '@/lib/utils'

interface CardProps extends React.ComponentProps<'div'> {
  /** Lift the card off the page with the shared surface shadow (floating panels). */
  raised?: boolean
}

/** The account usage popover's panel as a page block: bordered, rounded, roomy. */
export function Card({ className, raised = false, ...props }: CardProps) {
  return (
    <div
      className={cn(cardClass, 'grid grid-cols-[minmax(0,1fr)] gap-3.5 p-4', raised && surfaceShadowClass, className)}
      data-slot="card"
      {...props}
    />
  )
}

interface CardHeaderProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  /** Right side of the header: a link or a small action. */
  action?: React.ReactNode
  /** Muted line under the title. */
  description?: React.ReactNode
  title: React.ReactNode
}

/** Muted title on the left, an action on the right, an optional line below. */
export function CardHeader({ action, className, description, title, ...props }: CardHeaderProps) {
  return (
    <div className={cn('grid gap-0.5', className)} data-slot="card-header" {...props}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <p className="min-w-0 truncate text-muted-foreground">{title}</p>
        {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      {description && <p className="truncate text-xs text-muted-foreground">{description}</p>}
    </div>
  )
}

interface CardSectionProps extends Omit<React.ComponentProps<'section'>, 'title'> {
  /** The section's uppercase header. */
  label?: React.ReactNode
}

/** A group of rows under a hairline, named by an uppercase header. */
export function CardSection({ children, className, label, ...props }: CardSectionProps) {
  return (
    <section className={cn(cardSectionClass, 'grid gap-0.5', className)} data-slot="card-section" {...props}>
      {label && <SectionHeader className="pb-1">{label}</SectionHeader>}
      {children}
    </section>
  )
}

export function SectionHeader({ className, ...props }: React.ComponentProps<'p'>) {
  return <p className={cn(sectionHeaderClass, className)} data-slot="section-header" {...props} />
}

interface RowProps extends Omit<React.ComponentProps<'div'>, 'title'> {
  label: React.ReactNode
  /** Right side: a value, a time, a count, a control. */
  meta?: React.ReactNode
}

/** One line of a card: label on the left in body text, meta on the right, muted. */
export function Row({ children, className, label, meta, ...props }: RowProps) {
  return (
    <div className={cn('grid gap-1.5', className)} data-slot="card-row" {...props}>
      <div className={cn(rowClass, children ? 'py-0' : undefined)}>
        <span className="min-w-0 truncate text-foreground">{label}</span>
        {meta !== undefined && <span className={rowMetaClass}>{meta}</span>}
      </div>
      {children}
    </div>
  )
}

export function Hint({ className, ...props }: React.ComponentProps<'p'>) {
  return <p className={cn(hintClass, className)} data-slot="hint" {...props} />
}
