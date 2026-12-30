/**
 * Tune Maker icons: simple 24×24 SVGs in currentColor, drawn big and round for
 * children. Each button that uses one still has a title and aria-label.
 */
import type { ReactNode } from 'react'

function Svg({ children, size = 26 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  )
}

export const IconHome = () => (
  <Svg>
    <path d="M3.5 11 12 4l8.5 7" />
    <path d="M6 9.5V20h12V9.5" fill="currentColor" fillOpacity={0.25} />
    <path d="M10 20v-5h4v5" />
  </Svg>
)

export const IconToStart = () => (
  <Svg>
    <path d="M6 5v14" />
    <path d="M19 5.5v13L9 12z" fill="currentColor" />
  </Svg>
)

export const IconPlay = () => (
  <Svg size={30}>
    <path d="M8 4.5v15a1 1 0 0 0 1.5.9l11-7.5a1 1 0 0 0 0-1.8l-11-7.5A1 1 0 0 0 8 4.5z" fill="currentColor" strokeWidth={1.5} />
  </Svg>
)

export const IconStop = () => (
  <Svg size={28}>
    <rect x="5.5" y="5.5" width="13" height="13" rx="2.5" fill="currentColor" />
  </Svg>
)

export const IconRecord = () => (
  <Svg>
    <circle cx="12" cy="12" r="7" fill="currentColor" stroke="none" />
  </Svg>
)

export const IconMetronome = () => (
  <Svg>
    <path d="M9 3.5h6l3.5 17h-13z" fill="currentColor" fillOpacity={0.2} />
    <path d="M12 16.5 17.5 6" />
    <circle cx="15.6" cy="9.6" r="1.6" fill="currentColor" />
    <path d="M6.5 16.5h11" />
  </Svg>
)

/** A cartoon hand, palm out. `left` mirrors it. */
export function IconHand({ left = false }: { left?: boolean }) {
  return (
    <Svg size={30}>
      <g transform={left ? 'translate(24 0) scale(-1 1)' : undefined} stroke="currentColor" fill="currentColor">
        <rect x="6.5" y="11" width="11" height="10.5" rx="4.5" strokeWidth={1} />
        <path d="M8 12V6.5M11 12V3.8M14 12V4.3M16.6 12.5V7" strokeWidth={3} />
        <path d="M7 16.5 3.6 12.6" strokeWidth={3} />
      </g>
    </Svg>
  )
}

/** Note-length symbols for the grid: 1 beat ♩, ½ beat ♪, ¼ beat ♬. */
export function IconNote({ flags }: { flags: 0 | 1 | 2 }) {
  return (
    <Svg>
      <ellipse cx="9" cy="17.5" rx="4" ry="3" transform="rotate(-20 9 17.5)" fill="currentColor" strokeWidth={1.5} />
      <path d="M12.7 16.6V3.5" />
      {flags >= 1 && <path d="M12.7 3.5c0 3 5 3.5 4.2 8" />}
      {flags >= 2 && <path d="M12.7 7.5c0 3 5 3.5 4.2 8" />}
    </Svg>
  )
}

export function IconZoom({ plus }: { plus: boolean }) {
  return (
    <Svg>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21" strokeWidth={3} />
      <path d="M7.5 10.5h6" />
      {plus && <path d="M10.5 7.5v6" />}
    </Svg>
  )
}

/** A little piano: small (few keys) or big (many keys). */
export function IconPiano({ big }: { big: boolean }) {
  const n = big ? 8 : 3
  const w = big ? 2.75 : 4
  const x0 = 12 - (n * w) / 2
  const blacks = big ? [0, 1, 3, 4, 5, 7] : [0, 1]
  return (
    <Svg size={30}>
      <rect x={x0} y="5" width={n * w} height="14" rx="1.5" fill="#fff" stroke="none" />
      {Array.from({ length: n - 1 }, (_, i) => (
        <path key={i} d={`M${x0 + w * (i + 1)} 5v14`} stroke="#1d1d21" strokeWidth={0.8} />
      ))}
      {blacks.map((i) =>
        i < n - 1 ? (
          <rect key={'b' + i} x={x0 + w * (i + 1) - w * 0.32} y="5" width={w * 0.64} height="8.5" fill="#1d1d21" stroke="none" />
        ) : null,
      )}
    </Svg>
  )
}

export const IconUndo = () => (
  <Svg>
    <path d="M8.5 5 4 9.5 8.5 14" />
    <path d="M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3" />
  </Svg>
)

export const IconRedo = () => (
  <Svg>
    <path d="M15.5 5 20 9.5 15.5 14" />
    <path d="M19.5 9.5H10a5.5 5.5 0 0 0 0 11h3" />
  </Svg>
)

export const IconTrash = () => (
  <Svg>
    <path d="M4 6.5h16" />
    <path d="M9.5 6.5V4h5v2.5" />
    <path d="M6 6.5 7.2 20h9.6L18 6.5" fill="currentColor" fillOpacity={0.2} />
    <path d="M10 10.5v6M14 10.5v6" strokeWidth={2} />
  </Svg>
)

/** Put the tune into my folder. */
export const IconSave = () => (
  <Svg>
    <path d="M3 8V19a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 19V10a1.5 1.5 0 0 0-1.5-1.5h-7l-2-2.5h-6A1.5 1.5 0 0 0 3 7.5z" fill="currentColor" fillOpacity={0.2} />
    <path d="M12 10.5v7M8.8 14.5l3.2 3.2 3.2-3.2" />
  </Svg>
)

/** Clear the board: a broom. */
export const IconBroom = () => (
  <Svg>
    <path d="M20 3.5 12.5 11" strokeWidth={2.6} />
    <path d="M9.5 9.5l5 5-3.5 6.5c-2.5-.5-5.5-2-7.5-4.5z" fill="currentColor" fillOpacity={0.25} />
    <path d="M8.2 15.5 5.6 18M10.5 17.3l-2.2 2.9" strokeWidth={1.8} />
  </Svg>
)

export const IconCheck = () => (
  <Svg>
    <path d="M4.5 12.5 9.5 17.5 19.5 6.5" strokeWidth={3} />
  </Svg>
)

/** My tunes: a folder with a note on it. */
export const IconFolder = () => (
  <Svg>
    <path d="M3 8V19a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 21 19V10a1.5 1.5 0 0 0-1.5-1.5h-7l-2-2.5h-6A1.5 1.5 0 0 0 3 7.5z" fill="currentColor" fillOpacity={0.2} />
    <circle cx="11" cy="16.5" r="1.8" fill="currentColor" strokeWidth={1.2} />
    <path d="M12.8 16.5v-5.5l2.8 1" strokeWidth={1.8} />
  </Svg>
)

/** A new, empty page. */
export const IconNew = () => (
  <Svg>
    <path d="M6 3h8l4.5 4.5V21H6z" fill="currentColor" fillOpacity={0.15} />
    <path d="M14 3v4.5h4.5" strokeWidth={1.8} />
    <path d="M12.2 11v7M8.7 14.5h7" />
  </Svg>
)

export const IconClose = () => (
  <Svg>
    <path d="M6 6l12 12M18 6 6 18" strokeWidth={3} />
  </Svg>
)

/** Send a tune out as a file. */
export const IconExport = () => (
  <Svg>
    <path d="M4 14v5.5h16V14" />
    <path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5" />
  </Svg>
)

/** Bring a tune in from a file. */
export const IconImport = () => (
  <Svg>
    <path d="M4 14v5.5h16V14" />
    <path d="M12 4v11.5M7.5 11 12 15.5 16.5 11" />
  </Svg>
)

export const IconStar = () => (
  <Svg>
    <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="currentColor" strokeWidth={1.5} />
  </Svg>
)

export const IconPencil = () => (
  <Svg size={18}>
    <path d="M4 20l1-4.5L15.5 5l3.5 3.5L8.5 19z" fill="currentColor" fillOpacity={0.2} />
  </Svg>
)
