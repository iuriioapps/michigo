import preview from '../../../.storybook/preview';
import { Badge } from './badge';

const meta = preview.meta({ component: Badge, args: { children: '12' } });

export const Accent = meta.story();

export const Muted = meta.story({ args: { tone: 'muted', children: '2' } });

export const Wide = meta.story({ args: { children: '99+' } });
