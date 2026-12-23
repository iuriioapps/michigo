import type { StartupState } from '@michigo/core/schemas';

import { type StateStream, createStateStream } from './state-stream';

export interface Startup extends Pick<StateStream<StartupState>, 'set' | 'subscribe'> {
    retry(): void;
}

export function createStartup(retry: () => void): Startup {
    return { ...createStateStream<StartupState>({ state: 'opening' }), retry };
}
