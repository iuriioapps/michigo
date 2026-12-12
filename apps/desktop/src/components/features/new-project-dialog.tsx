import { PROJECT_NAME_MAX_LENGTH } from '@michigo/core/schemas';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { NameDialog } from '@/components/features/name-dialog';

function NewProjectDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { t } = useTranslation();

    return (
        <NameDialog
            open={open}
            onClose={onClose}
            title={t('newProject.title')}
            submitLabel={t('newProject.submit')}
            maxLength={PROJECT_NAME_MAX_LENGTH}
            // shortcut: the Projects are fixtures, so Create only closes, until the Project feature writes to main.
            onSubmit={() => undefined}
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

    const openDialog = useCallback(() => {
        setOpen(true);
    }, []);
    const closeDialog = useCallback(() => {
        setOpen(false);
    }, []);

    return (
        <NewProjectContext.Provider value={openDialog}>
            {children}
            <NewProjectDialog open={open} onClose={closeDialog} />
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
