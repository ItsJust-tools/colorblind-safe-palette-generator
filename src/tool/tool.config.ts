import type { ToolConfig } from '@itsjust/core';

export const toolConfig = {
  id: 'colorblind-safe-palette-generator',
  name: 'Colorblind Safe Palette Generator',
  description:
    'Generates colorblind-safe color palettes by simulating how colors appear under different types of color vision deficiency and recommending palettes that stay distinguishable for everyone.',
  version: '1.0.0',
  exportFormats: ['json', 'png', 'jpeg', 'webp', 'pdf'],
  features: {
    export: true,
    autoSave: true,
    undoRedo: true,
    sidebar: true,
    statusBar: true,
    darkMode: true,
  },
  theme: {
    accent: '#0d9488',
    accentHover: '#0f766e',
    accentSubtle: 'rgba(13, 148, 136, 0.08)',
    brand: 'Colorblind Safe Palette Generator',
    icon: '👁️',
  },
  shortcuts: [
    {
      title: 'Colorblind Safe Palette Generator',
      shortcuts: [
        {
          keys: 'Ctrl+Shift+C',
          label: 'Copy palette',
          description: 'copy the palette as hex values',
        },
        {
          keys: 'Ctrl+Shift+N',
          label: 'Generate palette',
          description: 'build a recommended safe palette',
        },
        { keys: 'N', label: 'Add color', description: 'add a color to the palette' },
        { keys: 'Backspace', label: 'Remove last color', description: 'remove the newest color' },
        {
          keys: '1 / 2 / 3',
          label: 'Toggle simulation',
          description: 'protanopia / deuteranopia / tritanopia',
        },
        {
          keys: 'Ctrl+Shift+U',
          label: 'Copy share URL',
          description: 'copy a URL that restores this palette',
        },
      ],
    },
  ],
} satisfies ToolConfig;

export default toolConfig;
