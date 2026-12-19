import { ORPCError } from '@orpc/client';
import { fn } from 'storybook/test';

import preview from '../../.storybook/preview';
import { withRouter } from '../../.storybook/router';

import { RouteError, RouteNotFound, RoutePending } from './route-fallbacks';

// The preview draws every story in light and dark, so each landmark appears twice. In the app
// the header sits inside <main>, where it is no banner.
const parameters = {
    a11y: {
        config: {
            rules: [
                { id: 'landmark-unique', enabled: false },
                { id: 'landmark-no-duplicate-banner', enabled: false }
            ]
        }
    }
};

const meta = preview.meta({ parameters, decorators: [withRouter] });

export const NotFound = meta.story({ render: () => <RouteNotFound /> });

export const Pending = meta.story({ render: () => <RoutePending /> });

export const Error = meta.story({
    render: () => <RouteError error={new ORPCError('INTERNAL_SERVER_ERROR')} reset={fn()} />
});
