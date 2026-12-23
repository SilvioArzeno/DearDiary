// Design tokens from the prototype (reference/index.html).
export const color = {
  background: '#ffffff',
  ink: '#4a1030',
  soft: '#855068',
  line: '#f6e3ea',
  hot: '#cf1759',
  tint: '#fdeef3',
  wine: '#5b1239',
  mic: '#ff5c93',
  micIcon: '#3a0720',
  dockText: '#ffffff',
  dockButton: '#ffc4d6',
  dockSoft: '#f3b9cd',
  dockLog: '#ff9dbd',
  out: '#a5798d', // month view: days of other months
  leaf: '#3f7a52',
  petal1: '#e23a77',
  petal2: '#f0709c',
};

export const font = {
  display: 'YesevaOne_400Regular',
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
};

export const radius = { dock: 32, card: 26, row: 16, pill: 22, seg: 24, badge: 15, dialog: 28 };
export const space = { side: 24 };
export const WIDE = 1000; // seven columns from this width, as the prototype's media query
export const NARROW_MONTH = 700; // month view shows counts instead of titles below this
