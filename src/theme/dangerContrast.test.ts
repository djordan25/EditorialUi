import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { brightness, contrast, declaredVar, linearRgb, ruleBody, themes } from '../test-utils/tokenContrast';

/*
 * White text on a solid danger fill: EdButton variant="danger" and EdDialog's own danger
 * action. Measured from the source in both themes, at rest, on hover and pressed, against
 * WCAG AA's 4.5:1 for text. Hover and pressed are a `filter: brightness(k)` on the whole
 * button, so the text darkens with the fill and the contrast falls a little in each state.
 */
const components = join(__dirname, '..', 'components', 'EditorialUI');
const surfaces = [
    ['EdButton .danger', join(components, 'EdButton', 'EdButton.module.scss'), '.danger'],
    ['EdDialog .fallbackDanger', join(components, 'EdDialog', 'EdDialog.module.scss'), '.fallbackDanger'],
] as const;

/** Every brightness factor a rule's nested states apply (hover, pressed). */
const brightnessFactors = (body: string): number[] =>
    [...body.matchAll(/filter:\s*brightness\(\s*([\d.]+)\s*\)/g)].map((m) => Number(m[1]));

describe('solid danger fills keep white text at 4.5:1', () => {
    it('measures a known failure: white on the dark theme\'s text-and-dot red', () => {
        const dark = themes[1][1];
        expect(contrast('#ffffff', dark.get('--ed-color-status-danger')!)).toBeLessThan(4.5);
    });

    describe.each(surfaces)('%s', (_name, file, selector) => {
        const body = ruleBody(readFileSync(file, 'utf8'), selector);
        const fill = declaredVar(body, 'background');
        const text = declaredVar(body, 'color');
        const factors = [1, ...brightnessFactors(body)];

        it('has hover and pressed states to measure', () => {
            expect(factors.length).toBeGreaterThan(1);
        });

        it.each(themes)('in the %s theme, at rest and in every state', (_theme, tokens) => {
            const bg = linearRgb(tokens.get(fill)!);
            const fg = linearRgb(tokens.get(text)!);
            for (const k of factors) {
                // The filter applies to the text as well as the fill.
                expect(contrast(brightness(fg, k), brightness(bg, k)), `${fill} at brightness(${k})`).toBeGreaterThanOrEqual(4.5);
            }
        });
    });
});
