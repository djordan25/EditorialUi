import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Test helpers for measuring contrast from source: the colour tokens a stylesheet names,
 * resolved per theme from tokens-v2.scss, converted to sRGB and run through the WCAG
 * formula. Tests only; not part of the package.
 */

const themeDir = join(__dirname, '..', 'theme');

const tokenSource = readFileSync(join(themeDir, 'tokens-v2.scss'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');

const themeBlock = (theme: 'light' | 'dark') => {
    const tokens = new Map<string, string>();
    for (const [, selector, body] of tokenSource.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const isDark = selector.includes(`[data-theme='dark']`);
        if (theme === 'light' ? isDark : !isDark) continue;
        if (theme === 'light' && !selector.includes(':root')) continue;
        for (const [, name, value] of body.matchAll(/(--ed-[\w-]+)\s*:\s*([^;]+);/g)) tokens.set(name, value.trim());
    }
    return tokens;
};

/** Every `--ed-*` token's value in each theme (dark inherits what it doesn't override). */
export const lightTokens = themeBlock('light');
export const darkTokens = new Map([...lightTokens, ...themeBlock('dark')]);
export const themes = [
    ['light', lightTokens],
    ['dark', darkTokens],
] as const;

/**
 * The body of the first rule in `stylesheet` whose whole selector is `selector` on its own
 * (not one of a group such as `.a, .b { … }` written over several lines).
 */
export const ruleBody = (stylesheet: string, selector: string): string => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rule = new RegExp(`(?:^|\\n)[ \\t]*${escaped}\\s*\\{([\\s\\S]*?)\\n\\s*\\}`, 'g');
    for (const match of stylesheet.matchAll(rule)) {
        if (stylesheet.slice(0, match.index).trimEnd().endsWith(',')) continue;
        return match[1];
    }
    throw new Error(`no rule ${selector}`);
};

/** The `var(--…)` a rule body assigns to a property (top-level declarations only). */
export const declaredVar = (body: string, property: string): string => {
    const name = body.match(new RegExp(`(?:^|[\\s;{])${property}\\s*:\\s*var\\((--ed-[\\w-]+)\\)`))?.[1];
    if (!name) throw new Error(`the rule sets no ${property} token`);
    return name;
};

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGamma = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** Linear-light sRGB of a token value: #rrggbb or oklch(L% C H). */
export const linearRgb = (value: string): number[] => {
    const hex = value.match(/^#([0-9a-f]{6})$/i);
    if (hex) return [0, 2, 4].map((i) => toLinear(parseInt(hex[1].slice(i, i + 2), 16) / 255));
    const ok = value.match(/^oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)\s*\)$/);
    if (!ok) throw new Error(`unsupported colour ${value}`);
    const L = Number(ok[1]) / 100;
    const h = (Number(ok[3]) * Math.PI) / 180;
    const a = Number(ok[2]) * Math.cos(h);
    const b = Number(ok[2]) * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const clamp = (x: number) => Math.min(1, Math.max(0, x));
    return [
        clamp(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        clamp(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        clamp(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    ];
};

/** CSS `filter: brightness(k)` scales each gamma-encoded channel by k. */
export const brightness = (rgb: number[], k: number): number[] =>
    rgb.map((c) => toLinear(Math.min(1, toGamma(c) * k)));

const luminance = ([r, g, b]: number[]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** WCAG contrast ratio of two colours, each a token value or linear-light sRGB. */
export const contrast = (fg: string | number[], bg: string | number[]): number => {
    const lum = (c: string | number[]) => luminance(typeof c === 'string' ? linearRgb(c) : c);
    const [hi, lo] = [lum(fg), lum(bg)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};
