import { type RefObject, useEffect, useState } from 'react';

/** The width of an element as it resizes, or undefined before it is measured. */
export function useWidth(ref: RefObject<HTMLElement | null>): number | undefined {
    const [width, setWidth] = useState<number>();

    useEffect(() => {
        const element = ref.current;

        if (element === null) {
            return undefined;
        }
        const observer = new ResizeObserver(([entry]) => {
            setWidth(entry?.contentRect.width);
        });

        observer.observe(element);

        return () => {
            observer.disconnect();
        };
    }, [ref]);

    return width;
}
