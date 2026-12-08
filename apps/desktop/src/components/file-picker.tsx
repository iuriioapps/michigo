import { useRef, type ReactNode } from 'react';

import { Button, type ButtonSize } from '@/components/ui/button';

export interface FilePickerProps {
    /** Names the hidden input; the button's content names the button. */
    label: string;
    accept?: string;
    multiple?: boolean;
    /** Picks a folder instead of files; the files arrive with their paths inside it. */
    folder?: boolean;
    size?: ButtonSize;
    onPick: (files: File[]) => void;
    children: ReactNode;
}

/** A button that opens the system file picker through a hidden file input. */
export function FilePicker({
    label,
    accept,
    multiple,
    folder,
    size,
    onPick,
    children
}: FilePickerProps) {
    const input = useRef<HTMLInputElement>(null);

    return (
        <>
            <Button size={size} onClick={() => input.current?.click()}>
                {children}
            </Button>
            <input
                ref={input}
                type="file"
                hidden
                aria-label={label}
                accept={accept}
                multiple={multiple}
                // Chromium's attribute for a folder picker; React passes it through as written.
                {...(folder ? { webkitdirectory: '' } : {})}
                onChange={event => {
                    const files = [...(event.target.files ?? [])];

                    // The same file picked again must fire a change too.
                    event.target.value = '';
                    if (files.length > 0) {
                        onPick(files);
                    }
                }}
            />
        </>
    );
}
