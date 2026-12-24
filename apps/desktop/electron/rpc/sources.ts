import { addSource } from '../add-source';
import { os } from './base';

export const sources = {
    create: os.sources.create.handler(async ({ context, input: { projectId, title, text } }) =>
        addSource(context, { projectId, title, input: { content: text } })
    )
};
