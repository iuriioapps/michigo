import { os } from './base';

export const words = {
    get: os.words.get.handler(({ context, input }) =>
        context.stores(context.actionId).words.get(input.id)
    ),
    knownIn: os.words.knownIn.handler(({ context, input }) =>
        context.stores(context.actionId).words.knownIn(input.sourceId)
    ),
    setKnown: os.words.setKnown.handler(({ context, input }) =>
        context.stores(context.actionId).words.setKnown(input)
    )
};
