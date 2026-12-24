import { os } from './base';

export const settings = {
    get: os.settings.get.handler(({ context }) => context.stores(context.actionId).settings.get()),
    set: os.settings.set.handler(async ({ context, input }) => {
        await context.stores(context.actionId).settings.set(input);
        if (input.theme !== undefined) {
            context.applyTheme(input.theme);
        }
    })
};
