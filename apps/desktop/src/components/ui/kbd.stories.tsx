import preview from '../../../.storybook/preview';
import { Kbd } from './kbd';

const meta = preview.meta({ component: Kbd, args: { children: '⌘K' } });

export const Shortcut = meta.story();

export const TwoKeys = meta.story({ args: { children: 'Shift P' } });

export const Named = meta.story({ args: { children: 'Esc' } });
