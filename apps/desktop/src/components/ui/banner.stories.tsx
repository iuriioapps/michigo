import { Download } from 'lucide-react';

import preview from '../../../.storybook/preview';
import { Banner } from './banner';
import { Button } from './button';
import { TextLink } from './link';

const meta = preview.meta({ component: Banner });

export const Tones = meta.story({
    render: () => (
        <div className="flex flex-col gap-3">
            <Banner>
                The Grammar Patterns changed. Detection runs again when you open a Source.
            </Banner>
            <Banner tone="info">Meanings appear once JMdict finishes downloading.</Banner>
            <Banner tone="warn" action={<Button size="sm">Reset</Button>}>
                This Manifest URL is not the default. Files come from another host.
            </Banner>
            <Banner tone="error" action={<Button size="sm">Try again</Button>}>
                Anki did not answer at 127.0.0.1:8765.
            </Banner>
            <Banner tone="success">Michigo is up to date.</Banner>
        </div>
    )
});

export const Titled = meta.story({
    render: () => (
        <Banner
            tone="info"
            icon={Download}
            title="Michigo 1.2.0 is available"
            action={
                <Button size="sm" variant="primary">
                    Download
                </Button>
            }
        >
            Download it from the release page.{' '}
            <TextLink size="sm" href="#install">
                How to install
            </TextLink>
        </Banner>
    )
});
