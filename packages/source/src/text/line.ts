/** One piece of the text of a Source: a cue, a line of lyrics or a paragraph. */
export interface Line {
    readonly text: string;
    /** When it is on screen or sung, in milliseconds. Only a timed format has it. */
    readonly start?: number;
    readonly end?: number;
}
