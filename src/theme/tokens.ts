import { Platform, StatusBar } from 'react-native';

// Palette borrowed from the Sitness app: a violet-first accent set, a near-black dark theme
// tinted with the accent, flat grey surfaces and one 16px corner radius everywhere.

export const ACCENT_OPTIONS = [
  { label: 'Violet', value: '#A78BFA' },
  { label: 'Teal', value: '#2FB6A0' },
  { label: 'Amber', value: '#D89C46' },
  { label: 'Coral', value: '#EA6A50' },
];

/** Mixes a neutral grey level with 5% of the accent, optionally darkened by a factor. */
function tint(level: number, accentHex: string, share = 0.05, factor = 1): string {
  const n = parseInt(accentHex.slice(1), 16);
  const mix = (c: number) =>
    Math.min(255, Math.round((level * (1 - share) + c * share) * factor))
      .toString(16)
      .padStart(2, '0');
  return '#' + mix((n >> 16) & 255) + mix((n >> 8) & 255) + mix(n & 255);
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (parts: number[]) => '#' + parts.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('');

/** How well two colours stand apart, 1 to 21 (WCAG). Small text needs 4.5. */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = rgb(hex).map((c) => (c / 255 <= 0.03928 ? c / 255 / 12.92 : Math.pow((c / 255 + 0.055) / 1.055, 2.4)));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const LIGHT_WELL = '#E8EEF0';
/** White with some of the accent in it. */
const wash = (accent: string) => toHex(rgb(accent).map((c) => 255 + (c - 255) * 0.24));

/**
 * The accent for the light theme. The accents are made to glow on black and are too pale for text on white, so each is
 * darkened, in the same hue and just as vivid, until it can be read on every light surface.
 */
export function accentOnLight(accent: string): string {
  const [r, g, b] = rgb(accent).map((c) => c / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const start = (max + min) / 2;
  const sat = max === min ? 0 : (max - min) / (1 - Math.abs(2 * start - 1));
  const at = (l: number) => {
    const spread = sat * (1 - Math.abs(2 * l - 1));
    return toHex([r, g, b].map((c) => 255 * (l - spread / 2 + (max === min ? 0 : ((c - min) / (max - min)) * spread))));
  };
  let l = start;
  while (l > 0.1 && Math.min(contrast(at(l), LIGHT_WELL), contrast(at(l), wash(accent))) < 4.5) l -= 0.005;
  return at(l);
}

export type Colors = {
  bg: string;
  surface: string; // cards, list rows, sheets
  menuBg: string; // bottom tab bar
  well: string; // tags, tonal buttons: a step below the cards
  text: string;
  divider: string; // borders, tracks
  neutral500: string; // secondary text
  neutral700: string; // off switch track
  neutral800: string; // tag background
  accent100: string; // text and icons drawn on the accent
  accent800: string;
  accent: string;
  danger: string; // delete actions and destructive menu items
  outer: string; // margin around the column on wide windows
};

export function darkColors(accent: string): Colors {
  const control = tint(0x33, accent, 0.05, 0.5832); // Sitness "control grey"
  const track = tint(0x38, accent);
  const well = tint(0x13, accent);
  return {
    bg: tint(0x00, accent, 0.03), // Stage Light: 97% black + 3% accent
    surface: control,
    menuBg: tint(0x0c, accent, 0.05), // darker than the cards, so only the song and the controls are lit
    well,
    text: tint(0xee, accent),
    divider: track,
    neutral500: tint(0x99, accent),
    neutral700: track,
    neutral800: well,
    accent100: '#0B0814',
    accent800: tint(0x00, accent, 0.35),
    outer: tint(0x00, accent, 0.03),
    accent,
    danger: '#ff4d4f',
  };
}

export function lightColors(accent: string): Colors {
  return {
    bg: '#F4F6F7',
    surface: '#FFFFFF',
    menuBg: '#FFFFFF',
    well: LIGHT_WELL,
    text: '#111A1F',
    divider: '#DEE6E9',
    neutral500: '#53616B',
    neutral700: '#C9D3D7',
    neutral800: '#E8EEF0',
    accent100: '#FFFFFF',
    accent800: wash(accent),
    outer: '#E9EEF0',
    accent: accentOnLight(accent),
    danger: '#d9363e',
  };
}

export const RADIUS = { sm: 16, md: 16, lg: 16 };

/** Sitness's type scale (Ant Design Mobile sizes as Sitness uses them), at the 16px base. */
export const TYPE = {
  title: 22, // screen titles (Sitness .page-title / .title)
  body: 17, // list rows, inputs, buttons (adm list item / button)
  label: 15, // section headers (adm list header)
  small: 13, // secondary lines, descriptions (adm description)
  tiny: 12, // tags, small print (Sitness .small)
};

/** Sitness's icon sizes. */
export const ICON = {
  button: 24, // icons in the header's plain icon buttons
  tab: 22, // bottom tab bar
  inline: 20, // icons beside text
  small: 16, // chevrons and field icons
};

export const LAYOUT = {
  // Space above a screen's header: the status bar on a phone, a small gap in a browser.
  top: Platform.OS === 'web' ? 8 : (StatusBar.currentHeight ?? 44) + 8,
  headerHeight: 56, // Sitness .head / .page-head
  iconButton: 44, // Sitness .icon-btn
  round: 56, // Sitness .round (circular buttons)
  tabBar: 44, // bottom menu height, above the gesture area
  tabProtrude: 28, // how far the + button rises above the bottom menu (0: it sits inside the bar)
  maxWidth: 720, // Sitness .page.scrolling column
  wideAt: 700, // framed column from this width (in 16px units)
};
