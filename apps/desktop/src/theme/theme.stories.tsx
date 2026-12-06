import { Check, ChevronDown, ChevronRight, Folder, Search, X } from 'lucide-react';

import preview from '../../.storybook/preview';

const meta = preview.meta({ title: 'Theme' });

function Swatch({ className, name }: { className: string; name: string }) {
    return (
        <figure className="flex flex-col gap-1">
            <div className={`h-10 rounded-md border border-base ${className}`} />
            <figcaption className="code text-muted">{name}</figcaption>
        </figure>
    );
}

// Tailwind finds class names by scanning source text, so each name is spelled out in full.
const bg = {
    'base': 'bg-base',
    'surface': 'bg-surface',
    'muted': 'bg-muted',
    'accent': 'bg-accent',
    'inverse': 'bg-inverse',
    'success': 'bg-success',
    'warning': 'bg-warning',
    'error': 'bg-error',
    'highlight': 'bg-highlight',
    'mark': 'bg-mark',
    'scrim': 'bg-scrim',
    'primary': 'bg-primary',
    'primary-hover': 'bg-primary-hover',
    'primary-active': 'bg-primary-active',
    'success-solid': 'bg-success-solid',
    'error-solid': 'bg-error-solid',
    'border': 'bg-border',
    'border-strong': 'bg-border-strong',
    'meter-cov': 'bg-meter-cov',
    'meter-known': 'bg-meter-known',
    'meter-goal': 'bg-meter-goal',
    'jl5': 'bg-jl5',
    'jl4': 'bg-jl4',
    'jl3': 'bg-jl3',
    'jl2': 'bg-jl2',
    'jl1': 'bg-jl1',
    'ul-neutral': 'bg-ul-neutral'
} as const;

const fg = {
    heading: 'text-heading',
    body: 'text-body',
    muted: 'text-muted',
    accent: 'text-accent',
    success: 'text-success',
    warning: 'text-warning',
    error: 'text-error',
    danger: 'text-danger'
} as const;

const edge = {
    base: 'border-base',
    strong: 'border-strong',
    input: 'border-input',
    focus: 'border-focus',
    brand: 'border-brand',
    error: 'border-error'
} as const;

export const Colors = meta.story({
    render: () => (
        <div className="flex flex-col gap-6">
            <div className="grid grid-cols-6 gap-3">
                {Object.entries(bg).map(([name, className]) => (
                    <Swatch key={name} name={className} className={className} />
                ))}
            </div>
            <div className="grid grid-cols-6 gap-3">
                {Object.values(edge).map(className => (
                    <figure key={className} className="flex flex-col gap-1">
                        <div className={`h-10 rounded-md border-2 bg-base ${className}`} />
                        <figcaption className="code text-muted">{className}</figcaption>
                    </figure>
                ))}
            </div>
            <div className="flex flex-wrap gap-4">
                {Object.values(fg).map(className => (
                    <span key={className} className={className}>
                        {className}
                    </span>
                ))}
            </div>
        </div>
    )
});

export const Type = meta.story({
    render: () => (
        <div className="flex flex-col gap-4">
            <h1>Projects</h1>
            <h1 lang="ja">葬送のフリーレン</h1>
            <h2>
                Delete <span lang="ja">葬送のフリーレン</span>?
            </h2>
            <h3>Appearance</h3>
            <p lang="ja" className="font-read text-[22px]/[2.2] text-heading">
                旅の魔法使いは、小さな村に着いた。
            </p>
            <p>Coverage counts the words of a Source that you know.</p>
            <p className="text-[13px]">4,812 words, 1,105 unknown</p>
            <span className="text-sec">Part of speech</span>
            <span className="code">~/Library/Application Support/Michigo</span>
        </div>
    )
});

export const Elevation = meta.story({
    render: () => (
        <div className="flex gap-6">
            {['rounded-sm', 'rounded-md', 'rounded-lg', 'rounded-xl'].map(radius => (
                <div key={radius} className={`h-10 w-14 border border-strong bg-card ${radius}`} />
            ))}
            {['shadow-sm', 'shadow-lg', 'shadow-xl'].map(shadow => (
                <div key={shadow} className={`h-10 w-20 rounded-lg bg-card ${shadow}`} />
            ))}
        </div>
    )
});

export const Icons = meta.story({
    render: () => (
        <div className="flex items-center gap-4 text-heading">
            <Folder aria-hidden />
            <Search aria-hidden />
            <ChevronRight aria-hidden className="size-3.5" />
            <ChevronDown aria-hidden className="size-3.5" />
            <X aria-hidden className="size-3" />
            <Check aria-hidden className="size-3" />
        </div>
    )
});
