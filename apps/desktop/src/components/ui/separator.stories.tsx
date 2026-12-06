import preview from '../../../.storybook/preview';
import { Separator } from './separator';

const meta = preview.meta({ component: Separator });

export const Horizontal = meta.story({
    render: () => (
        <div className="flex w-56 flex-col gap-3 text-[13px]">
            <span>Appearance</span>
            <Separator />
            <span>Data folder</span>
        </div>
    )
});

export const Vertical = meta.story({
    render: () => (
        <div className="flex items-center gap-2 text-[13px]">
            <span>Scope</span>
            <Separator orientation="vertical" />
            <span>Known</span>
        </div>
    )
});
