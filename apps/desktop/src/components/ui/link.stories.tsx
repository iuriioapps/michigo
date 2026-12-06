import preview from '../../../.storybook/preview';
import { TextLink } from './link';

const meta = preview.meta({
    component: TextLink,
    args: { href: '#install', children: 'How to install' }
});

export const Accent = meta.story();

export const Small = meta.story({ args: { size: 'sm', children: 'Reset to tokenizer value' } });

export const OnToast = meta.story({
    render: () => (
        <div className="inline-flex items-center gap-3 rounded-md bg-inverse py-2 pr-2 pl-4 text-inverse">
            <span className="text-[13px]">An update for JMdict is available.</span>
            <TextLink tone="inherit" size="sm" href="#settings">
                Settings
            </TextLink>
        </div>
    )
});
