import { useRef, type ReactNode } from 'react';

import { Button, type ButtonSize } from '@/components/ui/button';

export interface FilePickerProps {
    /** Names the hidden input; the button's content names the button. */
    label: string;
    accept?: string;
    multiple?: boolean;
    size?: ButtonSize;
    /** Keeps the focus on the button, but opens nothing. */
    busy?: boolean;
    onPick: (files: File[]) => void;
    children: ReactNode;
}

/** A button that opens the system file picker through a hidden file input. */
export function FilePicker({
    label,
    accept,
    multiple,
    size,
    busy,
    onPick,
    children
}: FilePickerProps) {
    const input = useRef<HTMLInputElement>(null);

    return (
        <>
            <Button
                size={size}
                aria-disabled={busy || undefined}
                onClick={() => {
                    if (busy !== true) {
                        input.current?.click();
                    }
                }}
            >
                {children}
            </Button>
            <input
                ref={input}
                type="file"
                hidden
                aria-label={label}
                accept={accept}
                multiple={multiple}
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
