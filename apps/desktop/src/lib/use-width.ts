import { type RefObject, useLayoutEffect, useState } from 'react';

/** The width of an element as it resizes, or undefined before it is measured. */
export function useWidth(ref: RefObject<HTMLElement | null>): number | undefined {
    const [width, setWidth] = useState<number>();

    // Measured before the first paint, so a narrow view never flashes its wide columns.
    useLayoutEffect(() => {
        const element = ref.current;

        if (element === null) {
            return undefined;
        }
        setWidth(element.getBoundingClientRect().width);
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
