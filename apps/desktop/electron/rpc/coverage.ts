import { os } from './base';

export const coverage = {
    ofProject: os.coverage.ofProject.handler(({ context, input }) =>
        context.stores(context.actionId).coverage.ofProject(input.id)
    ),
    ofSource: os.coverage.ofSource.handler(({ context, input }) =>
        context.stores(context.actionId).coverage.ofSource(input.id)
    ),
    ofGroup: os.coverage.ofGroup.handler(({ context, input }) =>
        context.stores(context.actionId).coverage.ofGroup(input.id)
    ),
    inProject: os.coverage.inProject.handler(({ context, input }) =>
        context.stores(context.actionId).coverage.inProject(input.projectId)
    ),
    setOptions: os.coverage.setOptions.handler(({ context, input }) =>
        context.stores(context.actionId).coverage.setOptions(input)
    )
};
