import { NumberField } from '@base-ui/react/number-field';
import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { buttonClasses } from './button';

export interface NumberStepperProps extends NumberField.Root.Props {
    /** The accessible name of the value, such as "Text size". */
    label: string;
    /** Names for the buttons when the generic Decrease and Increase say too little. */
    decreaseLabel?: string;
    increaseLabel?: string;
}

/**
 * Minus, the value and plus. A button turns disabled at its limit. Arrow keys step the value,
 * so Base UI keeps the buttons out of the tab order and focus lands on the value.
 */
export function NumberStepper({
    label,
    decreaseLabel,
    increaseLabel,
    ...props
}: NumberStepperProps) {
    const { t } = useTranslation();
    const button = buttonClasses({ icon: 28 });

    return (
        <NumberField.Root {...props}>
            <NumberField.Group className="inline-flex items-center gap-1">
                <NumberField.Decrement
                    aria-label={decreaseLabel ?? t('ui.numberStepper.decrease')}
                    className={button}
                >
                    <Minus aria-hidden />
                </NumberField.Decrement>
                <NumberField.Input
                    aria-label={label}
                    className="h-7 w-11 rounded-sm bg-transparent text-center text-[13px] text-heading tabular-nums focus-visible:outline-offset-0"
                />
                <NumberField.Increment
                    aria-label={increaseLabel ?? t('ui.numberStepper.increase')}
                    className={button}
                >
                    <Plus aria-hidden />
                </NumberField.Increment>
            </NumberField.Group>
        </NumberField.Root>
    );
}
