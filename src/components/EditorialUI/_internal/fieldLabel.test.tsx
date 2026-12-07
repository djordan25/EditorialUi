import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { EdFieldLabelStyle } from './fieldLabel';
import { EdAutocomplete } from '../EdAutocomplete';
import { EdComboBox } from '../EdComboBox';
import { EdDisclosure } from '../EdDisclosure';
import { EdInlineSelect } from '../EdInlineSelect';
import { EdPasswordInput } from '../EdPasswordInput';
import { EdSelect } from '../EdSelect';
import { EdTagSelect } from '../EdTagSelect';
import { EdTextField } from '../EdTextField';
import { ruleBody } from '../../../test-utils/tokenContrast';

const options = [
    { value: 'a', label: 'Alpha' },
    { value: 'b', label: 'Beta' },
];

/** Each field that takes labelStyle, rendered with the label "Owner". */
const fields: [string, (labelStyle?: EdFieldLabelStyle) => ReactElement][] = [
    ['EdTextField', (s) => <EdTextField label="Owner" labelStyle={s} required />],
    ['EdPasswordInput', (s) => <EdPasswordInput label="Owner" labelStyle={s} required />],
    ['EdSelect', (s) => <EdSelect label="Owner" labelStyle={s} options={options} required />],
    ['EdComboBox', (s) => <EdComboBox label="Owner" labelStyle={s} options={options} required />],
    ['EdAutocomplete', (s) => <EdAutocomplete label="Owner" labelStyle={s} options={options} required />],
    ['EdTagSelect', (s) => <EdTagSelect label="Owner" labelStyle={s} options={options} required />],
    [
        'EdInlineSelect',
        (s) => (
            <EdInlineSelect label="Owner" labelStyle={s} options={options} value={null} onChange={() => {}} required />
        ),
    ],
];

const labelOf = () => {
    const label = screen.getByText('Owner');
    expect(label.tagName).toBe('LABEL');
    return label;
};

describe('labelStyle on fields', () => {
    it.each(fields)('%s draws the eyebrow label by default', (_name, field) => {
        render(field());
        expect(labelOf()).toHaveClass('label');
        expect(labelOf()).not.toHaveClass('labelPlain');
    });

    it.each(fields)('%s draws a plain label with labelStyle="plain", keeping its wiring and marker', (_name, field) => {
        render(field('plain'));
        const label = labelOf();
        expect(label).toHaveClass('label', 'labelPlain', 'labelRequired');
        // Still the control's own label.
        const control = document.getElementById(label.getAttribute('for')!);
        expect(control).not.toBeNull();
        expect(control).toHaveAttribute('aria-required', 'true');
    });

    it.each(fields)('%s draws the eyebrow label with labelStyle="eyebrow"', (_name, field) => {
        render(field('eyebrow'));
        expect(labelOf()).not.toHaveClass('labelPlain');
    });
});

/*
 * jsdom applies no stylesheet, so the look is checked from the source: every field's
 * `.labelPlain` follows its `.label` (equal specificity, so source order decides) and
 * includes the shared plain mixin, which turns the eyebrow off.
 */
describe('the plain label style', () => {
    const dir = join(__dirname, '..');
    const mixin = readFileSync(join(__dirname, '_field-label.scss'), 'utf8');

    it('is sentence case, 12px sans, medium, primary text', () => {
        const body = mixin.match(/@mixin plain \{([\s\S]*?)\n\}/)?.[1] ?? '';
        expect(body).toMatch(/text-transform:\s*none;/);
        expect(body).toMatch(/letter-spacing:\s*normal;/);
        expect(body).toMatch(/font-family:\s*var\(--ed-font-sans\);/);
        expect(body).toMatch(/font-size:\s*var\(--ed-font-size-xs\);/);
        expect(body).toMatch(/font-weight:\s*var\(--ed-font-weight-medium\);/);
        expect(body).toMatch(/color:\s*var\(--ed-color-text-primary\);/);
    });

    it.each(fields.map(([name]) => name).filter((n) => n !== 'EdPasswordInput'))(
        "%s's .labelPlain follows .label and includes the mixin",
        (name) => {
            const scss = readFileSync(join(dir, name, `${name}.module.scss`), 'utf8');
            expect(ruleBody(scss, '.labelPlain')).toMatch(/@include field-label\.plain;/);
            expect(scss.search(/^\.labelPlain \{/m)).toBeGreaterThan(scss.search(/^\.label \{/m));
        },
    );
});

describe('EdDisclosure variant', () => {
    it('is ruled with an eyebrow trigger by default', () => {
        const { container } = render(<EdDisclosure label="More">Body</EdDisclosure>);
        expect(container.firstChild).not.toHaveClass('plain');
    });

    it('drops the rules and plain-styles the trigger with variant="plain", keeping the button', () => {
        const { container } = render(
            <EdDisclosure variant="plain" label="More">
                Body
            </EdDisclosure>,
        );
        expect(container.firstChild).toHaveClass('root', 'plain');
        expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-expanded', 'false');
    });

    it('its plain look: no rules; a sentence-case trigger in the brand colour, on hover too', () => {
        const scss = readFileSync(join(__dirname, '..', 'EdDisclosure', 'EdDisclosure.module.scss'), 'utf8');
        const plain = ruleBody(scss, '.plain');
        expect(plain).toMatch(/border-top:\s*0;/);
        expect(plain).toMatch(/border-bottom:\s*0;/);
        expect(plain).toMatch(/text-transform:\s*none;/);
        expect(plain).toMatch(/letter-spacing:\s*normal;/);
        expect(plain).toMatch(/color:\s*var\(--ed-color-brand\);[\s\S]*&:hover \{ color: var\(--ed-color-brand\); \}/);
        expect(scss.search(/^\.plain \{/m)).toBeGreaterThan(scss.search(/^\.trigger \{/m));
    });
});
