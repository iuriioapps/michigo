import { os } from './base';

export const tokenizer = {
    state: os.tokenizer.state.handler(({ context, signal }) =>
        context.tokenizerSetup.subscribe(signal)
    ),
    // The page follows the attempt through `state`.
    retry: os.tokenizer.retry.handler(({ context }) => {
        void context.tokenizerSetup.start();
    })
};
