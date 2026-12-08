import preview from '../../../.storybook/preview';
import { Card } from './card';
import { Meta } from './meta';

const meta = preview.meta({ component: Card });

export const Default = meta.story({
    render: () => (
        <Card className="flex max-w-80 flex-col gap-1.5">
            <div className="flex items-center gap-2 text-base">
                <span lang="ja" className="font-semibold text-heading">
                    鹹い
                </span>
                <span lang="ja" className="text-heading">
                    からい
                </span>
                <Meta>JMdict</Meta>
            </div>
            <span className="text-[13px]">salty (rarely written with this kanji)</span>
        </Card>
    )
});

const rows = [
    ['JMdict', 'Dictionary', '2026-11-01'],
    ['大辞林', 'imported', '2026-10-12'],
    ['KANJIDIC2', 'Kanji', '2026-11-01']
] as const;

export const Flush = meta.story({
    render: () => (
        <Card padding="flush" className="max-w-80">
            <table className="w-full">
                <tbody>
                    {rows.map(([name, kind, date]) => (
                        <tr key={name} className="border-b border-base last:border-b-0">
                            <td className="px-2 py-1" lang={name === '大辞林' ? 'ja' : undefined}>
                                {name}
                            </td>
                            <td className="px-2 py-1 text-[13px] text-muted">{kind}</td>
                            <td className="px-2 py-1 text-right text-[13px] tabular-nums">
                                {date}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </Card>
    )
});

export const Large = meta.story({
    render: () => (
        <Card padding="large" className="flex max-w-80 flex-col gap-4">
            <h2 lang="ja">星降る森の旅人</h2>
            <span className="text-[40px]/none font-semibold text-heading tabular-nums">87.4%</span>
        </Card>
    )
});
