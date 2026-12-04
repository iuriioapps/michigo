import { defineConfig } from 'i18next-cli';

export default defineConfig({
    locales: ['en'],
    extract: {
        input: ['src/**/*.{ts,tsx}'],
        output: 'src/locales/{{language}}/{{namespace}}.json'
    },
    types: {
        input: ['src/locales/en/*.json'],
        output: 'src/i18n/i18next.d.ts',
        resourcesFile: 'src/i18n/resources.d.ts'
    },
    lint: {
        // Custom components (`<Button>`, `<PageHeader title>`) carry learner text too.
        acceptedTags: 'all',
        ignore: [
            'src/**/*.test.{ts,tsx}',
            'src/**/*.stories.tsx',
            'src/test/**',
            'src/routeTree.gen.ts'
        ]
    }
});
