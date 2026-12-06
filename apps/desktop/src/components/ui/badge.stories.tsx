import preview from '../../../.storybook/preview';
import { Badge } from './badge';

const meta = preview.meta({
    component: Badge,
    args: { children: '12' }
});

export const Accent = meta.story({ args: { variant: 'accent' } });

export const Muted = meta.story({ args: { variant: 'muted' } });

export const Outline = meta.story({ args: { variant: 'outline', children: '99+' } });
