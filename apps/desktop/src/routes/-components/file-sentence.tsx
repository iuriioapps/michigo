import { Trans } from 'react-i18next';

import { textLang } from '@/lib/lang';

type Reason = 'format' | 'noJapanese' | 'unreadable' | 'tooLong' | 'encrypted' | 'link';

/** A sentence about a file, its name in the file's own language. */
export function FileSentence({
    i18nKey,
    file
}: {
    i18nKey:
        | `addSource.reason.${Reason | 'changed'}`
        | 'addSource.current'
        | 'addSource.readingFile';
    file: string;
}) {
    return (
        <Trans
            i18nKey={i18nKey}
            values={{ file }}
            components={{ file: <span lang={textLang(file)} /> }}
        />
    );
}
