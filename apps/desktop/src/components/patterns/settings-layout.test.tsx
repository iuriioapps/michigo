import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from '../ui/button';
import { SegmentedControl } from '../ui/segmented-control';
import { Switch } from '../ui/switch';
import { SettingRow } from './settings-layout';

describe('SettingRow', () => {
    it('names a Base UI control by the label and describes it by the description', () => {
        render(
            <SettingRow
                label="Show pitch accent"
                description="Marks the accent over each word."
                control={<Switch />}
            />
        );

        expect(
            screen.getByRole('switch', { name: 'Show pitch accent' })
        ).toHaveAccessibleDescription('Marks the accent over each word.');
    });

    it('names any other control through the ids it spreads', () => {
        render(
            <SettingRow
                label="Theme"
                description="System follows the operating system."
                control={aria => (
                    <SegmentedControl
                        {...aria}
                        options={[{ value: 'light', label: 'Light' }]}
                        value="light"
                    />
                )}
            />
        );

        expect(screen.getByRole('radiogroup', { name: 'Theme' })).toHaveAccessibleDescription(
            'System follows the operating system.'
        );
    });

    it('keeps the name of a button and describes it by the description', () => {
        render(
            <SettingRow
                label="Reader text"
                description="Text size and font."
                control={aria => (
                    <Button aria-describedby={aria['aria-describedby']}>Reading options</Button>
                )}
            />
        );

        expect(screen.getByRole('button', { name: 'Reading options' })).toHaveAccessibleDescription(
            'Text size and font.'
        );
    });
});
