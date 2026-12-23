import { os } from './base';

export const manifest = {
    get: os.manifest.get.handler(({ context }) => context.manifest.info(context.log.main))
};
