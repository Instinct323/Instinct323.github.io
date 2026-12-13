const contentWidthTokens = {
  compact: 'var(--page-width-compact)',
  standard: 'var(--page-width-standard)',
  wide: 'var(--page-width-wide)',
};

const homeText = {
  '--text-strong': 'var(--shell-home-text-strong)',
  '--text-body': 'var(--shell-home-text-body)',
  '--text-muted': 'var(--shell-home-text-muted)',
};

const shellText = {
  default: {},
  home: homeText,
  about: homeText,
  photography: {
    '--text-strong': 'var(--shell-text-strong-photography)',
    '--text-body': 'var(--shell-text-body-photography)',
    '--text-muted': 'var(--shell-text-muted-photography)',
  },
};

export type Shell = keyof typeof shellText;
export type ContentWidth = keyof typeof contentWidthTokens;

export function buildShellStyle(shell: Shell, contentWidth: ContentWidth): string {
  if (!Object.hasOwn(contentWidthTokens, contentWidth)) {
    throw new Error(`Unknown contentWidth token: "${contentWidth}". Expected one of: ${Object.keys(contentWidthTokens).join(', ')}.`);
  }

  return Object.entries({
    '--layout-content-width': contentWidthTokens[contentWidth],
    ...shellText[shell],
  }).map(([name, value]) => `${name}: ${value}`).join('; ');
}
