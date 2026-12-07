import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { contrast, declaredVar, lightTokens, ruleBody, themes } from '../../../test-utils/tokenContrast';
import { EdAppBar, EdAppBarNav, EdAppBarNavItem, EdAppBarNavMenu } from './EdAppBar';

describe('EdAppBar', () => {
    it('renders the brand, version, navigation and the right-hand slot', () => {
        render(
            <EdAppBar
                brand="Acme"
                version="v0.51"
                nav={
                    <EdAppBarNav aria-label="Main">
                        <EdAppBarNavItem href="/models" active>Models</EdAppBarNavItem>
                        <EdAppBarNavItem href="/runs">Runs</EdAppBarNavItem>
                    </EdAppBarNav>
                }
                end={<span>all systems nominal</span>}
            />,
        );
        expect(screen.getByRole('banner')).toHaveTextContent('Acme');
        expect(screen.getByText('v0.51')).toBeInTheDocument();
        const nav = screen.getByRole('navigation', { name: 'Main' });
        expect(nav).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Models' })).toHaveAttribute('aria-current', 'page');
        expect(screen.getByRole('link', { name: 'Runs' })).not.toHaveAttribute('aria-current');
        expect(screen.getByText('all systems nominal')).toBeInTheDocument();
    });

    it('renders a router link in place of its own anchor with asChild', () => {
        render(
            <EdAppBarNavItem asChild active>
                <a href="/x" data-router="yes">Reports</a>
            </EdAppBarNavItem>,
        );
        const link = screen.getByRole('link', { name: 'Reports' });
        expect(link).toHaveAttribute('data-router', 'yes');
        expect(link).toHaveAttribute('aria-current', 'page');
    });

    it('opens a menu from a nav item', async () => {
        const user = userEvent.setup();
        const onSelect = vi.fn();
        render(
            <EdAppBarNavMenu
                label="Governance"
                items={[{ id: 'settings', label: 'Settings', onSelect }]}
            />,
        );
        await user.click(screen.getByRole('button', { name: /governance/i }));
        await user.click(await screen.findByRole('menuitem', { name: 'Settings' }));
        expect(onSelect).toHaveBeenCalled();
    });
});
/*
 * jsdom does not resolve the theme's custom properties, so contrast is computed
 * from the source: the colour tokens the stylesheet names, resolved per theme
 * from tokens-v2.scss, converted to sRGB and run through the WCAG formula.
 */
describe('EdAppBar version chip contrast', () => {
    const stylesheet = readFileSync(join(__dirname, 'EdAppBar.module.scss'), 'utf8');
    const ruleVar = (selector: string, property: string) => declaredVar(ruleBody(stylesheet, selector), property);

    it('checks its arithmetic against known pairs', () => {
        expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
        expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
        // Faint text on white: the failure this suite guards against.
        expect(contrast(lightTokens.get('--ed-color-text-faint')!, '#ffffff')).toBeLessThan(4.5);
    });

    it.each(themes)('version text reaches 4.5:1 on the bar in the %s theme', (_theme, tokens) => {
        const fg = tokens.get(ruleVar('.version', 'color'))!;
        const bg = tokens.get(ruleVar('.root', 'background'))!;
        expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
});
