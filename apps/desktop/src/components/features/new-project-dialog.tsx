import { PROJECT_NAME_MAX_LENGTH } from '@michigo/core/schemas';
import { useMutation } from '@tanstack/react-query';
import {
    createContext,
    useCallback,
    useContext,
    useRef,
    useState,
    type ReactNode,
    type RefObject
} from 'react';
import { useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';
import { orpc } from '@/lib/rpc';

function NewProjectDialog({
    open,
    onClose,
    opener
}: {
    open: boolean;
    onClose: () => void;
    opener: RefObject<Element | null>;
}) {
    const { t } = useTranslation();
    const create = useMutation(orpc.projects.create.mutationOptions());

    return (
        <NameDialog
            open={open}
            onClose={onClose}
            title={t('newProject.title')}
            submitLabel={t('newProject.submit')}
            maxLength={PROJECT_NAME_MAX_LENGTH}
            onSubmit={name => create.mutateAsync({ name })}
            // The first Project replaces the empty state and its button; the page header's stays.
            finalFocus={() =>
                opener.current?.isConnected === true ||
                document.querySelector<HTMLElement>('main button')
            }
        />
    );
}

const NewProjectContext = createContext<(() => void) | null>(null);

/**
 * Owns the one New Project dialog for the whole app.
 *
 * It lives in the shell rather than in a route because two things open it from
 * different places in the tree — the page header on `/` and the `+` beside the
 * sidebar's project list — and because the sidebar is rendered on every route,
 * so the `+` has to work from anywhere, not only from the projects grid.
 */
export function NewProjectProvider({ children }: { children: ReactNode }) {
    const [open, setOpen] = useState(false);
    const opener = useRef<Element>(null);

    const openDialog = useCallback(() => {
        opener.current = document.activeElement;
        setOpen(true);
    }, []);
    const closeDialog = useCallback(() => {
        setOpen(false);
    }, []);

    return (
        <NewProjectContext.Provider value={openDialog}>
            {children}
            <NewProjectDialog open={open} onClose={closeDialog} opener={opener} />
        </NewProjectContext.Provider>
    );
}

/** Returns the function that opens the New Project dialog. */
export function useNewProject(): () => void {
    const openDialog = useContext(NewProjectContext);

    if (openDialog === null) {
        throw new Error('useNewProject must be used inside NewProjectProvider');
    }

    return openDialog;
}
