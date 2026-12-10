import { i18n } from '../i18n';
import en from '../locales/en/translation.json';

const open = '⟦';
const close = '⟧';
const fromCatalog = new RegExp(`${open}[^${close}]*${close}`, 'gu');
// `<Trans>` splits a marked sentence around its element, as in "⟦Delete " <span>name</span> "?⟧".
const splitStart = new RegExp(`${open}[^${close}]*$`, 'u');
const splitEnd = new RegExp(`^[^${open}]*${close}`, 'u');
const letter = /\p{L}/u;
const textAttributes = ['aria-label', 'title', 'placeholder', 'alt'];

interface Catalog {
    [key: string]: string | Catalog;
}

function wrap(catalog: Catalog): Catalog {
    return Object.fromEntries(
        Object.entries(catalog).map(([key, value]) => [
            key,
            typeof value === 'string' ? `${open}${value}${close}` : wrap(value)
        ])
    );
}

/**
 * Marks every catalog value, so text the screen shows outside the marks came
 * from somewhere else: a literal in an expression, an object literal, a
 * library. Returns the function that puts the English catalog back.
 */
export function markCatalogText(): () => void {
    i18n.addResourceBundle('en', 'translation', wrap(en), true, true);

    return () => {
        i18n.addResourceBundle('en', 'translation', en, true, true);
    };
}

function untranslated(text: string, allowed: ReadonlySet<string>): boolean {
    const rest = text.replace(fromCatalog, '').replace(splitStart, '').replace(splitEnd, '').trim();

    return letter.test(rest) && !allowed.has(rest);
}

// A link that `<Trans>` puts in a catalog sentence, as in "⟦File a " <a>bug report</a> ".⟧".
function linkInCatalogSentence(node: Node): boolean {
    const link = node.parentElement?.closest('a');

    return (
        link !== null &&
        link !== undefined &&
        splitStart.test(link.previousSibling?.textContent ?? '') &&
        splitEnd.test(link.nextSibling?.textContent ?? '')
    );
}

/**
 * Visible text and text attributes with letters outside the catalog marks.
 * `allowed` lists the data the test put on screen, such as Project names.
 * Dates are skipped: `InstantTime` formats them through the catalog. So is the hidden "x"
 * that Base UI puts in a meter or a progress bar for VoiceOver.
 */
export function findUntranslatedText(root: Element, allowed: readonly string[]): string[] {
    const allow = new Set(allowed);
    const found: string[] = [];
    const walker = root.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);

    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
        const text = node.textContent ?? '';

        if (
            node.parentElement?.closest('time') === null &&
            !(
                text.trim() === 'x' &&
                node.parentElement?.closest('[role="meter"], [role="progressbar"]') !== null
            ) &&
            // Data split by a <mark>, such as a Sentence with a search match, is whole in its parent.
            !(
                node.parentElement?.querySelector(':scope > mark') !== null &&
                allow.has(node.parentElement?.textContent?.trim() ?? '')
            ) &&
            !linkInCatalogSentence(node) &&
            untranslated(text, allow)
        ) {
            found.push(text.trim());
        }
    }
    for (const element of root.querySelectorAll('*')) {
        for (const name of textAttributes) {
            const value = element.getAttribute(name);

            if (value !== null && untranslated(value, allow)) {
                found.push(`${name}="${value}"`);
            }
        }
    }

    return found;
}
