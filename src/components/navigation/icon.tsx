const paths = {
  calendar: 'M3 5h18v16H3z M3 10h18 M7 2v6 M17 2v6 M8 15h8',
  snow: 'M12 2v20 M3.34 7l17.32 10 M3.34 17l17.32-10 M9 4l3 3 3-3 M9 20l3-3 3 3',
  repeat: 'M4 10V7h14l-3-3 M18 7l-3 3 M20 14v3H6l3 3 M6 17l3-3',
  skip: 'M4 5l12 7-12 7z M20 5v14',
  makeup: 'M3 5h18v16H3z M3 10h18 M7 2v6 M17 2v6 M12 12v7 M8.5 15.5h7',
  command: 'M3 3h8v8H3z M15 3h6v5h-6z M3 15h8v6H3z M15 12h6v9h-6z',
  people:
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-2c0-7 14-7 14 0v2 M16 5c5 0 5 6 1 7 M18 15q4 1 4 6',
  book: 'M3 4q5-1 9 2 4-3 9-2v15q-5-1-9 2-4-3-9-2z M12 6v15',
  radio: 'M3 8h18v12H3z M7 8l11-6 M7 13h3 M7 16h4 M16 14h2',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15',
  chart: 'M3 3v18h18 M7 16v-4 M12 16V8 M17 16V5',
  settings: 'M3 7h5m4 0h9 M3 17h11m4 0h3 M8 4h4v6H8z M14 14h4v6h-4z',
  badge: 'm12 2 8 4v7q0 4-8 9-8-5-8-9V6z M8 12l3 3 5-6',
  box: 'm3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10',
  menu: 'M3 5h18 M3 12h18 M3 19h18',
  down: 'm6 9 6 6 6-6',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
  timer: 'M10 2h4 M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16 M12 9v4l2 2',
  display: 'M3 4h18v12H3z M8 20h8 M12 16v4',
  star: 'm12 3 2.6 5.6 6.1.6-4.6 4.1 1.3 6-5.4-3.1-5.4 3.1 1.3-6L3.3 9.2l6.1-.6z',
  sidebar: 'M3 4h18v16H3z M9 4v16',
  check: 'M4 4h16v12H8l-4 4z M8 10l3 3 5-6',
  sound: 'M3 9h4l5-4v14l-5-4H3z M16 9q2 3 0 6 M19 6q4 6 0 12',
  mute: 'M3 9h4l5-4v14l-5-4H3z M16 9l5 6 M21 9l-5 6',
  exit: 'M10 3H4v18h6 M9 12h12 M16 7l5 5-5 5',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  external: 'M14 4h6v6 M20 4l-9 9 M18 14v6H4V6h6',
  refresh: 'M20 11a8 8 0 0 0-14.7-4.4L4 8 M4 4v4h4 M4 13a8 8 0 0 0 14.7 4.4L20 16 M20 20v-4h-4',
  expand: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21c0-5 16-5 16 0',
}
export type IconName = keyof typeof paths
export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      aria-hidden="true"
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
