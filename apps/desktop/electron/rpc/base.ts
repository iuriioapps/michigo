import { randomUUID } from 'node:crypto';

import { type Logger, MichigoError } from '@michigo/core';
import type { Theme } from '@michigo/core/schemas';
import type { Stores } from '@michigo/storage';
import type { TokenizerClient } from '@michigo/tokenizer';
import { mapEventIterator } from '@orpc/client';
import { ORPCError, ValidationError, implement } from '@orpc/server';
import { ZodRealError } from 'zod';
import type { $ZodIssue } from 'zod/v4/core';

import { contract } from '../../shared/contract';
import type { BatchReader } from '../batch';
import type { ManifestSource } from '../manifest-source';
import type { Startup } from '../startup';
import type { TokenizerSetup } from '../tokenizer-setup';
import type { MainErrors } from './app';
import type { RendererLineLimit } from './log';

/** What handlers share. `registerRpc` makes one for the life of the process. */
export interface RpcContext {
    readonly log: { readonly main: Logger; readonly renderer: Logger };
    /** The last lines of the log file, at most `count`. */
    readonly logTail: (count: number) => Promise<string[]>;
    readonly mainErrors: MainErrors;
    readonly rendererLines: RendererLineLimit;
    readonly startup: Startup;
    readonly tokenizerSetup: TokenizerSetup;
    readonly tokenizer: Pick<TokenizerClient, 'run' | 'setUserWords'>;
    readonly batch: BatchReader;
    readonly manifest: ManifestSource;
    /** The stores, whose log lines carry the `actionId` of the call that uses them. */
    readonly stores: (actionId?: string) => Stores;
    readonly applyTheme: (theme: Theme) => void;
    readonly dataDir: string;
    /** Set by `logCalls` for each call. */
    readonly actionId?: string;
}

/** Each domain file implements its part of the contract from here. */
export const os = implement(contract).$context<RpcContext>();

// oRPC wraps a failed input parse. Every input schema is zod, so the issues are
// zod issues, and rewrapping them lets the logger print their paths and codes.
// `ZodRealError` is the subclass that zod throws: unlike a bare `ZodError`, it is an `Error`.
function loggable(error: unknown): unknown {
    if (!(error instanceof ORPCError) || !(error.cause instanceof ValidationError)) {
        return error;
    }
    const { issues } = error.cause;

    return issues.every(isZodIssue) ? new ZodRealError([...issues]) : error;
}

function isZodIssue(issue: ValidationError['issues'][number]): issue is $ZodIssue {
    return 'code' in issue && typeof issue.code === 'string';
}

// The renderer shows a code, never a message. A Michigo error's message is its
// code, so it crosses as the ORPCError code and message. oRPC turns any other
// error into INTERNAL_SERVER_ERROR, so that message stays in main.
function forRenderer(error: unknown): unknown {
    return error instanceof MichigoError
        ? new ORPCError(error.message, { message: error.message, cause: error })
        : error;
}

function isStream(output: unknown): output is AsyncIterator<unknown, unknown, unknown> {
    return typeof output === 'object' && output !== null && Symbol.asyncIterator in output;
}

/**
 * Makes the `actionId` of each call and logs its start, its end and any failure.
 * It runs before input validation, so a call that fails the schema is logged too.
 * It also hands the renderer the code of a Michigo error, from a call or a stream.
 */
export const logCalls = os.middleware(async ({ context, next, path, procedure }) => {
    const log = context.log.main;
    const channel = path.join('.');
    const quiet = procedure['~orpc'].meta.quiet === true;
    const actionId = randomUUID();
    const started = performance.now();
    const durationMs = () => Math.round(performance.now() - started);

    if (!quiet) {
        log.info('ipc', 'ipc.start', { actionId, channel });
    }
    try {
        const result = await next({ context: { actionId } });

        if (!quiet) {
            log.info('ipc', 'ipc.end', { actionId, channel, durationMs: durationMs() });
        }
        if (!isStream(result.output)) {
            return result;
        }

        // A stream fails after the call has returned, so its error is mapped as it comes.
        return {
            ...result,
            output: mapEventIterator(result.output, {
                value: async value => value,
                error: async error => forRenderer(error)
            })
        };
    } catch (error) {
        log.error(
            'ipc',
            'ipc.failed',
            { actionId, channel, durationMs: durationMs() },
            loggable(error)
        );
        throw forRenderer(error);
    }
});
