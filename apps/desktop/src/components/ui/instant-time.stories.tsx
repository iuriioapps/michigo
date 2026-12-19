import preview from '../../../.storybook/preview';
import { InstantTime } from './instant-time';

const meta = preview.meta({
    component: InstantTime,
    // 2026-11-14T01:12:00Z
    args: { value: 1_794_877_920_000, format: 'date' }
});

export const DateOnly = meta.story({});

export const DateTime = meta.story({ args: { format: 'dateTime' } });
