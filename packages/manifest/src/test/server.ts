import type { LogFields, Logger } from '@michigo/core';
import { type RequestListener, type Server, createServer } from 'node:http';
import { onTestFinished } from 'vitest';

/** Serves one test on a free port, and returns the address. */
export async function serve(listener: RequestListener): Promise<string> {
    const server = createServer(listener);
    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });
    onTestFinished(() => {
        server.closeAllConnections();
        server.close();
    });

    return addressOf(server);
}

/** An address where nothing listens. */
export async function closedAddress(): Promise<string> {
    const server = createServer();
    await new Promise<void>(resolve => {
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = addressOf(server);
    await new Promise(resolve => {
        server.close(resolve);
    });

    return address;
}

function addressOf(server: Server): string {
    const address = server.address();
    if (address === null || typeof address === 'string') {
        throw new Error('the test server has no port');
    }

    return `http://127.0.0.1:${String(address.port)}`;
}

export interface LogLine {
    readonly level: string;
    readonly event: string;
    readonly fields: LogFields | undefined;
}

/** A logger that keeps its lines. */
export function captureLog(): Logger & { readonly lines: LogLine[] } {
    const lines: LogLine[] = [];
    const write = (level: string) => (_scope: string, event: string, fields?: LogFields) => {
        lines.push({ level, event, fields });
    };

    return { lines, info: write('info'), warn: write('warn'), error: write('error') };
}
