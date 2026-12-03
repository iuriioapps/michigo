import { ORPCError } from '@orpc/client';

/**
 * The code to show for a failure, never its message. A call to main rejects
 * with an `ORPCError` whose code is a Michigo code, `BAD_REQUEST` or
 * `INTERNAL_SERVER_ERROR`; its message may be oRPC's own English. Any other
 * error is a fault in the renderer, and its message may hold the learner's text.
 */
export function errorCode(error: unknown): string {
    return error instanceof ORPCError ? error.code : 'renderer.uncaught';
}
