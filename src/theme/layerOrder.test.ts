import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * The default layer order. Selects, menus, comboboxes and the date picker portal their
 * lists to <body>, so a list opened inside a dialog or drawer competes with it on
 * z-index alone: dropdowns and popovers must sit above every modal surface, and below
 * tooltips, the command palette and toasts.
 */
const tokenSource = readFileSync(join(__dirname, 'tokens-v2.scss'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
);

const z = (name: string): number => {
    const match = tokenSource.match(new RegExp(`--ed-z-${name}:\\s*(\\d+);`));
    if (!match) throw new Error(`--ed-z-${name} is not defined`);
    return Number(match[1]);
};

const componentsDir = join(__dirname, '..', 'components');
const moduleFiles = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) return moduleFiles(path);
        return entry.name.endsWith('.module.scss') ? [path] : [];
    });

describe('default layer order', () => {
    const modalLayers = ['overlay', 'drawer', 'modal'];
    const floatingLayers = ['dropdown', 'popover'];
    const topLayers = ['tooltip', 'command-palette', 'toast'];

    it.each(floatingLayers)('--ed-z-%s opens above the overlay, drawers and modals', (layer) => {
        for (const below of modalLayers) expect(z(layer), `${layer} over ${below}`).toBeGreaterThan(z(below));
    });

    it.each(floatingLayers)('--ed-z-%s stays below tooltips, the command palette and toasts', (layer) => {
        for (const above of topLayers) expect(z(layer), `${layer} under ${above}`).toBeLessThan(z(above));
    });

    it('a popover opens above a dropdown', () => {
        expect(z('popover')).toBeGreaterThan(z('dropdown'));
    });

    it('no component sets a numeric z-index of its own on a floating surface', () => {
        const offenders = moduleFiles(componentsDir).flatMap((file) =>
            [...readFileSync(file, 'utf8').matchAll(/z-index:\s*(\d{3,})/g)].map((m) => `${file}: ${m[0]}`),
        );
        expect(offenders).toEqual([]);
    });
});
