import { Check } from 'lucide-react';

import preview from '../../../.storybook/preview';
import { Meta } from './meta';

const meta = preview.meta({ component: Meta, args: { children: '28 Sources' } });

export const Default = meta.story();

export const WithIcon = meta.story({
    args: {
        children: (
            <>
                <Check aria-hidden />
                Target of 95% reached
            </>
        )
    }
});

export const Japanese = meta.story({ args: { tone: 'jp', children: 'シン' } });

export const Current = meta.story({ args: { tone: 'current', children: 'から' } });
