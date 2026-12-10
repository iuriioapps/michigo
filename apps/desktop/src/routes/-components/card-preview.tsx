import { useTranslation } from 'react-i18next';

import { cardFields, type CardFormat, type QueuedCard } from '@/fake/queue';
import { textLang } from '@/lib/lang';

// Quotes too, as a value can land in an attribute.
const escape = (text: string) =>
    text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

/** The `lang` attribute for a value, or nothing for a value that is not Japanese. */
function langAttribute(value: string): string {
    const lang = textLang(value);

    return lang === undefined ? '' : ` lang="${lang}"`;
}

// What each field holds, by the name the fixture gives it.
// shortcut: fields map by name, until the Card Queue feature fills them from the card format.
function valueOf(card: QueuedCard, field: string): string {
    const values: Partial<Record<string, string>> = {
        'Expression': card.spelling,
        'Reading': card.reading,
        'Glossary': card.meaning,
        'Sentence': card.sentence ?? '',
        'Audio': card.spelling,
        'Sentence audio': card.sentence ?? ''
    };

    return values[field] ?? '';
}

/**
 * The note a Queued card becomes, drawn in a sandboxed frame: a card template is the learner's
 * HTML, so it runs with no scripts and no access to the app.
 */
export function CardPreview({ card, format }: { card: QueuedCard; format: CardFormat }) {
    const { t } = useTranslation();
    const fields = cardFields[format]
        .map(
            (field, index) =>
                `<div class="field${index === 0 ? ' first' : ''}"><div class="name">${escape(field)}</div>` +
                `<div class="value"${langAttribute(valueOf(card, field))}>${escape(valueOf(card, field))}</div></div>`
        )
        .join('');
    const document =
        '<!doctype html><html lang="en"><head><meta charset="utf-8"><style>' +
        'body{margin:0;padding:1.25rem;font:0.9375rem/1.6 system-ui,sans-serif;background:#fffaf2;color:#1f2328}' +
        '.field{padding:0.5rem 0}.name{font-size:0.75rem;color:#5b6170;font-family:system-ui,sans-serif}' +
        '.first{padding-bottom:1rem;margin-bottom:0.5rem;border-bottom:2px solid #b9d7f5}' +
        '.first .value{font-size:2.25rem;line-height:1.3}' +
        `</style></head><body>${fields}</body></html>`;

    return (
        <iframe
            title={t('queue.previewFrame', { word: card.spelling })}
            sandbox=""
            srcDoc={document}
            className="h-120 w-full rounded-lg border border-base"
        />
    );
}
