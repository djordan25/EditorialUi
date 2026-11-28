import type { Meta, StoryObj } from '@storybook/react';
import { EdAvatar } from './EdAvatar';

const meta: Meta<typeof EdAvatar> = {
    title: 'EditorialUI/Display/EdAvatar',
    component: EdAvatar,
    parameters: { layout: 'padded' },
    args: { name: 'Anika Rao', size: 'sm' },
    argTypes: { size: { control: 'radio', options: ['sm', 'md'] } },
};
export default meta;

type Story = StoryObj<typeof EdAvatar>;

export const Default: Story = {};

export const Row: Story = {
    render: () => (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {['Anika Rao', 'Tomás Ferreira', 'Henrik Lindqvist', 'Priya'].map(n => (
                <EdAvatar key={n} name={n} />
            ))}
            <EdAvatar name="Mei Tanaka" size="md" />
        </div>
    ),
};

// Made from code points, so the source holds no character a tool could mangle.
// Three men joined by zero-width joiners: one character no font draws as one glyph, so it shows as three figures.
const threeFigures = String.fromCodePoint(0x1f468, 0x200d, 0x1f468, 0x200d, 0x1f468);
// Devanagari conjuncts, each with a vowel sign: one character each, wider than a letter.
const conjunctAi = String.fromCodePoint(0x0926, 0x094d, 0x0927, 0x094d, 0x0930, 0x094d, 0x092f, 0x0948);
const conjunctUu = String.fromCodePoint(0x0928, 0x094d, 0x0926, 0x094d, 0x0930, 0x094d, 0x092f, 0x0942);

/** Characters wider than the circle are clipped by it, at both sizes, never spilling out. */
export const WideCharacters: Story = {
    render: () => (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {(['sm', 'md'] as const).map(size => (
                <span key={size} style={{ display: 'contents' }}>
                    <EdAvatar name={threeFigures + ' Smith'} size={size} data-case={`figures-${size}`} />
                    <EdAvatar name={conjunctAi + ' ' + conjunctUu} size={size} data-case={`conjuncts-${size}`} />
                </span>
            ))}
        </div>
    ),
};
