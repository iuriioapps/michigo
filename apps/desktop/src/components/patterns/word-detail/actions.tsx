import { ChevronDown, Plus } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import * as Menu from '@/components/ui/menu';
import { Meta } from '@/components/ui/meta';
import * as Tooltip from '@/components/ui/tooltip';
import { textLang } from '@/lib/lang';

export interface WordListMembership {
    id: string;
    name: string;
    member: boolean;
    /** A list of this Project, or a global one. */
    scope: 'project' | 'global';
}

export type CardQueueState = 'none' | 'queued' | 'inAnki' | 'ankiOff';

/**
 * "Add to Word List": a Menu of checkbox items, grouped by scope, that stays open while the
 * learner picks, and a last item that starts a new list.
 */
export function WordLists({
    lists,
    onChange,
    onNew
}: {
    lists: readonly WordListMembership[];
    onChange: (id: string, member: boolean) => void;
    onNew: () => void;
}) {
    const { t } = useTranslation();
    const group = (scope: WordListMembership['scope'], label: string) => {
        const members = lists.filter(list => list.scope === scope);

        return members.length === 0 ? null : (
            <Menu.Group>
                <Menu.GroupLabel>{label}</Menu.GroupLabel>
                {members.map(list => (
                    <Menu.CheckboxItem
                        key={list.id}
                        checked={list.member}
                        onCheckedChange={member => {
                            onChange(list.id, member);
                        }}
                    >
                        <span lang={textLang(list.name)}>{list.name}</span>
                    </Menu.CheckboxItem>
                ))}
            </Menu.Group>
        );
    };

    return (
        <Menu.Root>
            <Menu.Trigger render={<Button size="sm" />}>
                {t('patterns.wordDetail.addToWordList')}
                <ChevronDown aria-hidden />
            </Menu.Trigger>
            <Menu.Popup aria-label={t('patterns.wordDetail.addToWordList')}>
                {group('project', t('patterns.wordDetail.scope.project'))}
                {group('global', t('patterns.wordDetail.globalLists'))}
                <Menu.Separator />
                <Menu.Item onClick={onNew}>
                    <Plus aria-hidden />
                    {t('patterns.wordDetail.newWordList')}
                </Menu.Item>
            </Menu.Popup>
        </Menu.Root>
    );
}

export function CardQueue({
    state,
    onAdd,
    onRemove
}: {
    state: CardQueueState;
    onAdd: () => void;
    onRemove: () => void;
}) {
    const { t } = useTranslation();
    const reasonId = useId();

    switch (state) {
        case 'queued': {
            return (
                <>
                    <Meta>{t('patterns.wordDetail.queued')}</Meta>
                    <Button
                        size="sm"
                        aria-label={t('patterns.wordDetail.removeFromCardQueue')}
                        onClick={onRemove}
                    >
                        {t('patterns.wordDetail.remove')}
                    </Button>
                </>
            );
        }
        case 'inAnki': {
            return <Chip tone="warn">{t('patterns.wordDetail.inAnki')}</Chip>;
        }
        case 'ankiOff': {
            return (
                <Tooltip.Root>
                    {/* aria-disabled keeps the button focusable, so the tooltip's reason is reachable. */}
                    <Tooltip.Trigger
                        render={<Button size="sm" aria-disabled aria-describedby={reasonId} />}
                    >
                        {t('patterns.wordDetail.addToCardQueue')}
                    </Tooltip.Trigger>
                    <span id={reasonId} className="sr-only">
                        {t('patterns.wordDetail.ankiOff')}
                    </span>
                    <Tooltip.Popup>{t('patterns.wordDetail.ankiOff')}</Tooltip.Popup>
                </Tooltip.Root>
            );
        }
        default: {
            return (
                <Button size="sm" onClick={onAdd}>
                    {t('patterns.wordDetail.addToCardQueue')}
                </Button>
            );
        }
    }
}
