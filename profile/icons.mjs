// Logos from simple-icons, plus simple line icons ("line:name") for the ones it does not have.
import * as simpleIcons from 'simple-icons';

const LINE = {
  cloud: '<path d="M7 18.5h10.2a4.3 4.3 0 0 0 .6-8.55A6 6 0 0 0 6.3 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7.5 10.5v6M7.5 7.2v.1M11.5 16.5v-6M11.5 13c0-3.3 5-3.3 5 0v3.5"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
};

const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

export function icon(name, x, y, size, theme, background) {
  const place = `transform="translate(${x} ${y}) scale(${size / 24})"`;
  const logo = simpleIcons[`si${name[0].toUpperCase()}${name.slice(1)}`];
  if (logo) {
    // Brand colours that would vanish on the tile fall back to the text colour.
    const fill = contrast(`#${logo.hex}`, background) < 1.8 ? theme.text : `#${logo.hex}`;
    return `<path ${place} fill="${fill}" d="${logo.path}"/>`;
  }
  const line = LINE[name.replace(/^line:/, '')] ?? LINE.code;
  return `<g ${place} fill="none" stroke="${theme.text}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${line}</g>`;
}
