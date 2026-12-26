import type { Defs } from '../../core/model';
import { Center, Txt } from '../../core/ui';
import { shared } from './shared';

// Android: only the pages that are the same everywhere. The native ones are written for iOS (index.ios.tsx) and the web (index.web.tsx).
const Later = () => <Center><Txt dim>This page has no Android version yet.</Txt></Center>;
const missing = ['buttons', 'toggles', 'segmented', 'progress', 'fields', 'date', 'picker', 'menu', 'alert', 'actions', 'popover', 'list', 'rtl', 'color', 'pages', 'map', 'web', 'video', 'symbols'];
export const ui: Defs = {
  ...Object.fromEntries(missing.map((id) => [`ui.${id}`, { how: 'none' as const, Page: Later, skip: () => 'no Android page yet' }])),
  ...shared,
};
