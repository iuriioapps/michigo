import { fn } from 'storybook/test';

import preview from '../../../.storybook/preview';
import { TextLink } from './link';
import { Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from './table';

const meta = preview.meta({ component: Table });

type File = readonly [name: string, format: string, lines: string, words: string];

const files: readonly File[] = [
    ['S01E01 冒険の終わり.srt', 'SRT', '412', '655'],
    ['S01E02 別に魔法じゃなくたって….srt', 'SRT', '398', '702'],
    ['S01E03 人を殺す魔法.ass', 'ASS', '441', '688']
];

function FileRow({
    file: [name, format, lines, words],
    selected
}: {
    file: File;
    selected?: boolean;
}) {
    return (
        <TableRow aria-selected={selected}>
            <TableCell lang="ja">{name}</TableCell>
            <TableCell className="text-[13px]">{format}</TableCell>
            <TableCell numeric>{lines}</TableCell>
            <TableCell numeric>{words}</TableCell>
        </TableRow>
    );
}

// A group row, a selected row and numeric cells at the default density.
export const Default = meta.story({
    render: () => (
        <Table>
            <TableHead>
                <tr>
                    <TableHeaderCell>File</TableHeaderCell>
                    <TableHeaderCell>Format</TableHeaderCell>
                    <TableHeaderCell numeric>Lines</TableHeaderCell>
                    <TableHeaderCell numeric>Words</TableHeaderCell>
                </tr>
            </TableHead>
            <TableBody>
                <TableRow variant="group">
                    <TableCell colSpan={4}>Season 1</TableCell>
                </TableRow>
                <FileRow file={files[0]!} />
                <FileRow file={files[1]!} selected />
                <FileRow file={files[2]!} />
                <TableRow variant="group">
                    <TableCell colSpan={4}>Lyrics</TableCell>
                </TableRow>
                <FileRow file={['勇者.lrc', 'LRC', '48', '121']} />
            </TableBody>
        </Table>
    )
});

const levels = [
    ['N5', '612', '598', '98%'],
    ['N4', '540', '489', '91%'],
    ['N3', '811', '602', '74%'],
    ['N2', '702', '366', '52%'],
    ['N1', '655', '211', '32%'],
    ['No level', '1,492', '1,441', '97%']
] as const;

// Compact rows under a header that stays put while the box scrolls.
export const CompactStickyHeader = meta.story({
    render: () => (
        // A scroll box takes focus so the keyboard can scroll it. A named group, not a region,
        // because the light and dark copies of the story would repeat one landmark.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role -- see above
        <div role="group" className="max-h-36 overflow-auto" tabIndex={0} aria-label="JLPT levels">
            <Table density="compact">
                <TableHead sticky>
                    <tr>
                        <TableHeaderCell>JLPT level</TableHeaderCell>
                        <TableHeaderCell numeric>Words</TableHeaderCell>
                        <TableHeaderCell numeric>Known</TableHeaderCell>
                        <TableHeaderCell numeric>Share</TableHeaderCell>
                    </tr>
                </TableHead>
                <TableBody>
                    {levels.map(([level, words, known, share]) => (
                        <TableRow key={level}>
                            <TableCell>{level}</TableCell>
                            <TableCell numeric>{words}</TableCell>
                            <TableCell numeric>{known}</TableCell>
                            <TableCell numeric>{share}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    )
});

// The line where Coverage reaches the Coverage target, with its note.
export const CutLine = meta.story({
    render: () => (
        <Table density="compact">
            <TableBody>
                <TableRow>
                    <TableCell>Episode 1</TableCell>
                    <TableCell numeric>91%</TableCell>
                </TableRow>
                <TableRow variant="cut">
                    <TableCell>Episode 2</TableCell>
                    <TableCell numeric>88%</TableCell>
                </TableRow>
                <TableRow variant="gapnote">
                    <TableCell colSpan={2}>Gap words start here</TableCell>
                </TableRow>
                <TableRow>
                    <TableCell>Episode 3</TableCell>
                    <TableCell numeric>72%</TableCell>
                </TableRow>
            </TableBody>
        </Table>
    )
});

// Rows that open something on click: hover is live, and the selected row keeps its color.
// The name is the link that the keyboard and screen readers use.
export const ClickableRows = meta.story({
    render: () => (
        <Table>
            <TableBody>
                {files.map((file, index) => (
                    <TableRow key={file[0]} aria-selected={index === 1} onClick={fn()}>
                        <TableCell lang="ja">
                            <TextLink tone="inherit" href={`#file-${index}`}>
                                {file[0]}
                            </TextLink>
                        </TableCell>
                        <TableCell numeric>{file[3]}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
});

// Column widths from a `<colgroup>`; a long name wraps instead of widening its column.
export const FixedLayout = meta.story({
    render: () => (
        <Table layout="fixed">
            <colgroup>
                <col />
                <col className="w-20" />
                <col className="w-20" />
            </colgroup>
            <TableHead>
                <tr>
                    <TableHeaderCell>File</TableHeaderCell>
                    <TableHeaderCell numeric>Lines</TableHeaderCell>
                    <TableHeaderCell numeric>Words</TableHeaderCell>
                </tr>
            </TableHead>
            <TableBody>
                {files.map(file => (
                    <TableRow key={file[0]}>
                        <TableCell lang="ja">{file[0]}</TableCell>
                        <TableCell numeric>{file[2]}</TableCell>
                        <TableCell numeric>{file[3]}</TableCell>
                    </TableRow>
                ))}
            </TableBody>
        </Table>
    )
});

// Files dragged over the group row Season 1, which takes the drop.
export const GroupDropTarget = meta.story({
    render: () => (
        <Table>
            <TableBody>
                <TableRow variant="group" data-drop-target="">
                    <TableCell colSpan={4}>Season 1</TableCell>
                </TableRow>
                <FileRow file={files[0]!} />
                <TableRow variant="group">
                    <TableCell colSpan={4}>Season 2</TableCell>
                </TableRow>
            </TableBody>
        </Table>
    )
});
