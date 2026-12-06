import { cn } from '@/lib/utils'

// harness07's own mascot: a round little messenger with wing tufts on its
// head, drawn on a 16×13 grid. `#` is the body, `o` an eye, `w` a wing.
const ART = [
  '..ww........ww..',
  '.www........www.',
  '.wwww.####.wwww.',
  '..ww########ww..',
  '...##########...',
  '..############..',
  '..###o####o###..',
  '..###o####o###..',
  '..############..',
  '...##########...',
  '....########....',
  '....##....##....',
  '....##....##....'
]

const CELL = 1

/** The start screen's character, in the theme's accent; eyes cut through to the page. */
export function PixelMascot({ className }: { className?: string }) {
  const cells: { fill: 'body' | 'wing'; x: number; y: number }[] = []

  ART.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '#') {
        cells.push({ fill: 'body', x, y })
      } else if (ch === 'w') {
        cells.push({ fill: 'wing', x, y })
      }
    })
  )

  return (
    <svg
      aria-hidden
      className={cn('text-primary', className)}
      data-slot="pixel-mascot"
      shapeRendering="crispEdges"
      viewBox={`0 0 ${ART[0].length * CELL} ${ART.length * CELL}`}
    >
      {cells.map(cell => (
        <rect
          fill="currentColor"
          height={CELL}
          key={`${cell.x}:${cell.y}`}
          opacity={cell.fill === 'wing' ? 0.55 : 1}
          width={CELL}
          x={cell.x * CELL}
          y={cell.y * CELL}
        />
      ))}
    </svg>
  )
}
