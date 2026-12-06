import preview from '../../../.storybook/preview';
import { Meta } from '../ui/meta';
import { Switch } from '../ui/switch';
import { SidePanel, type SidePanelProps } from './side-panel';

// The panel portals into its own slot in the story, so both themes can show it open at once.
const meta = preview.meta({
    component: SidePanel,
    args: {
        'open': true,
        'aria-label': 'Word detail',
        'onClose': () => undefined,
        'children': null
    },
    render: function Render(args: SidePanelProps) {
        return (
            <div className="relative flex h-75 overflow-hidden rounded-lg border border-base">
                <p lang="ja" className="flex-1 px-8 py-6 font-read text-[20px]/loose">
                    旅の魔法使いは、小さな村に着いた。村の人たちは雪の中で彼女を待っていた。
                </p>
                <SidePanel {...args}>
                    <div className="flex flex-col gap-3">
                        <span lang="ja" className="text-[20px] font-semibold text-heading">
                            寿命
                        </span>
                        <Meta tone="jp">じゅみょう</Meta>
                        <label className="inline-flex items-center gap-2 text-[13px]">
                            <Switch />
                            Known
                        </label>
                    </div>
                </SidePanel>
            </div>
        );
    }
});

export const DockedNarrow = meta.story({ args: { size: 'narrow' } });

export const Docked = meta.story();

export const DockedWide = meta.story({ args: { size: 'wide' } });

export const DockedUltrawide = meta.story({ args: { size: 'ultrawide' } });

export const OverNarrow = meta.story({ args: { mode: 'over', size: 'narrow' } });

export const Over = meta.story({ args: { mode: 'over' } });

export const OverWide = meta.story({ args: { mode: 'over', size: 'wide' } });

export const OverUltrawide = meta.story({ args: { mode: 'over', size: 'ultrawide' } });
