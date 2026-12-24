/** What a bug report needs, as the learner pastes it into one. English, for whoever reads the report. */
export interface Diagnostics {
    readonly version: string;
    /** Such as `darwin-x64 25.6.0`. */
    readonly system: string;
    readonly electron: string;
    /** The build of the Tokenizer dictionary, or undefined when none is installed. */
    readonly tokenizerBuild: string | undefined;
    /** The last lines of the log, which never holds the learner's content, or the code of a failed read. */
    readonly log: { readonly lines: readonly string[] } | { readonly failed: string };
}

// GitHub refuses an issue of more than 65,536 characters. The learner's own words need room too.
const LOG_MAX_CHARS = 55_000;

export function formatDiagnostics({
    version,
    system,
    electron,
    tokenizerBuild,
    log
}: Diagnostics): string {
    return [
        `Michigo: ${version}`,
        `System: ${system}`,
        `Electron: ${electron}`,
        `Tokenizer dictionary: ${tokenizerBuild ?? 'not installed'}`,
        '',
        ...('failed' in log
            ? [`Log: could not be read (${log.failed})`]
            : // A fence, so GitHub shows the lines as they are.
              ['```json', ...newest(log.lines), '```']),
        ''
    ].join('\n');
}

/** The last lines that fit into a bug report. */
function newest(lines: readonly string[]): readonly string[] {
    let size = 0;
    const cut = lines.findLastIndex(line => {
        size += line.length + 1;

        return size > LOG_MAX_CHARS;
    });

    return lines.slice(cut + 1);
}
