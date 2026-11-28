#!/usr/bin/env node
/**
 * EditorialUI · EdAvatar's clip, checked by pixels
 *
 * EdAvatar's circle clips what it holds, so a character wider than the circle (a family emoji drawn as
 * separate figures, a Devanagari conjunct with a vowel sign) never spills out of it. That clip must never
 * cut initials that fit inside the circle: an accent above a capital, a cedilla or an ogonek below one, a
 * descender, the top of an emoji, a script's own marks. EdAvatar.test.tsx reads the stylesheet in jsdom,
 * which draws nothing, so a clip made some other way (contain: paint on the text, a clip-path, a smaller
 * circle) passes it. This check draws.
 *
 * Each case is rendered in a headless Chromium from the built Storybook, and the area around the avatar is
 * captured twice in the same page: as built, then with its clips turned off on the avatar, everything
 * inside it and everything around it up to the page's body (overflow, contain, content-visibility,
 * clip-path, clip, masks, filters), set inline with !important so no stylesheet rule outranks it, and with the
 * pseudo-elements of the avatar and everything inside it emptied. The two must match pixel for pixel:
 * whatever differs is something a clip cut, or a pseudo-element drew over. No stored image is compared, so
 * a font or platform can't make it fail falsely; where its fonts make initials wider than the circle, it
 * shows the real clip.
 *
 * Initials wider than the circle are cut by it, as designed: since v0.8.2 the initials stay on one line
 * and the circle cuts the end of what doesn't fit. Cases known to be that wide on some systems (`mayBeWide`:
 * a family emoji drawn as separate figures, two emoji, some Burmese and Gujarati names) are reported, with
 * how far their ink reaches past the circle, and not compared where they are that wide. Any other case
 * whose ink reaches past the circle fails.
 *
 * It shows it has teeth before it trusts a green run:
 *   - each case renders at its size (the space inside the circle) and, where initials are given, shows them;
 *   - each case's initials draw something (the same area with the initials hidden looks different);
 *   - turning the clip off does reach the circle: in the WideCharacters story, a character wider than its
 *     circle looks different with the clip off (at least one such case is required).
 *
 * Run (headless: no window opens; uses the Playwright and pngjs the library already holds):
 *   npm run build-storybook
 *   node verify/avatar-clip.mjs
 *
 * Env:
 *   STORYBOOK_DIR      the built Storybook (default ./storybook-static)
 *   AVATAR_CLIP_SHOTS  where each failing case's captures are written (default verify/__diff__/avatar-clip)
 *
 * Exit code: 0 when every check holds, 1 when one fails, 2 when it can't run.
 */

import { chromium } from 'playwright';
import { PNG } from 'pngjs';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve, extname } from 'node:path';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const STORYBOOK_DIR = resolve(process.env.STORYBOOK_DIR ?? join(ROOT, 'storybook-static'));
const SHOT_DIR = resolve(process.env.AVATAR_CLIP_SHOTS ?? join(__dirname, '__diff__', 'avatar-clip'));

const DEFAULT_STORY = 'editorialui-display-edavatar--default';
const WIDE_STORY = 'editorialui-display-edavatar--wide-characters';
const PAD = 8; // CSS px captured around the circle, so a cut that shows outside it is caught too
const SCALE = 4; // device pixels per CSS px: an accent's edge is a few device pixels
const INSIDE = { sm: 22, md: 28 }; // the space inside each circle, CSS px: EdAvatar's sizes

// Every name is made from code points, so this file holds no character a tool could mangle.
const cp = (...codes) => String.fromCodePoint(...codes);

/**
 * The cases, each at both sizes. Initials that fit inside the circle must look the same with the clip on
 * and off. `mayBeWide`: wider than the circle on some systems (by their fonts), where the circle is meant to
 * cut the end; there it is reported and not compared. `initials`: given initials, which must show as given.
 */
const NAMES = [
    { label: 'plain', name: 'Anika Rao' },
    { label: 'Q, its tail below the line', name: 'Quinn Young' },
    { label: 'E acute, A ring', name: cp(0xc9) + 'mile ' + cp(0xc5) + 'ngstr' + cp(0xf6) + 'm' },
    { label: 'O umlaut, A ring', name: cp(0xd6) + 'lund ' + cp(0xc5) + 'gren' },
    { label: 'A ring and acute', name: cp(0x1fa) + 'sa Lee' },
    { label: 'C cedilla, O stroke', name: cp(0xc7) + 'elik ' + cp(0xd8) + 'st' },
    { label: 'A ogonek, T cedilla', name: cp(0x104) + 'ka ' + cp(0x162) + 'epe' },
    { label: 'Polish dot above and ogonek', name: cp(0x17b) + 'ofia ' + cp(0x118) + 'ski' },
    { label: 'Latin capitals with two marks above', name: cp(0x1e7a) + 'na ' + cp(0x1e4e) + 'la' },
    { label: 'Vietnamese, marks above', name: cp(0x1ed6) + 'ng ' + cp(0x1ea4) + 'n' },
    { label: 'Vietnamese, marks above and below', name: cp(0x1ed8) + 'ng ' + cp(0x1ee2) + 'n' },
    { label: 'Vietnamese, decomposed marks', name: cp(0x4f, 0x302, 0x303) + 'ng ' + cp(0x41, 0x323, 0x302) + 'n' },
    { label: 'Greek capitals with tonos', name: cp(0x386) + 'nna ' + cp(0x38c) + 'lga' },
    { label: 'Cyrillic short i, yo', name: cp(0x419) + 'ana ' + cp(0x401) + 'lkin' },
    { label: 'sharp s, O umlaut', name: cp(0xdf) + 'tefan ' + cp(0xd6) + 'lund' },
    { label: 'given initials below the line', name: 'Jo Gray', initials: 'jg' },
    { label: 'given Vietnamese, stacked marks', name: 'Anh Le', initials: cp(0x1eab, 0x1ef1) },
    { label: 'emoji, D', name: cp(0x1f642) + 'ric Doe' },
    { label: 'skin tone', name: 'Sam ' + cp(0x1f44d, 0x1f3fd) + 'yes' },
    { label: 'flag', name: cp(0x1f1e8, 0x1f1e6) + ' Canada' },
    { label: 'family', name: cp(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467) + ' Smith', mayBeWide: true },
    { label: 'two emoji', name: cp(0x1f9d7) + 'b ' + cp(0x1f3d4) + 'm', mayBeWide: true },
    { label: 'Thai', name: cp(0x0e2a, 0x0e21) + ' ' + cp(0x0e43, 0x0e08) },
    { label: 'Thai, marks stacked above, a vowel below', name: cp(0x0e1b, 0x0e34, 0x0e48, 0x0e19) + ' ' + cp(0x0e2a, 0x0e38, 0x0e02) },
    { label: 'Thai, two marks above, a vowel below', name: cp(0x0e19, 0x0e31, 0x0e49, 0x0e19) + ' ' + cp(0x0e1f, 0x0e39, 0x0e01) },
    { label: 'Lao', name: cp(0x0eaa, 0x0eb4, 0x0ec8, 0x0e87) + ' ' + cp(0x0e9a, 0x0eb8, 0x0e99) },
    { label: 'Devanagari', name: cp(0x0930, 0x093e, 0x092e) + ' ' + cp(0x0932, 0x093e) },
    { label: 'Devanagari, vowel signs above', name: cp(0x0915, 0x093f, 0x0930, 0x0923) + ' ' + cp(0x092e, 0x0947, 0x0902, 0x0939, 0x0924, 0x093e) },
    { label: 'Devanagari, marks below', name: cp(0x0915, 0x0943, 0x0937, 0x094d, 0x0923) + ' ' + cp(0x0917, 0x0941, 0x092a, 0x094d, 0x0924, 0x093e) },
    { label: 'Devanagari, chandrabindu', name: cp(0x0906, 0x0901, 0x091a, 0x0932) + ' ' + cp(0x0908, 0x0936, 0x093e) },
    { label: 'Bengali', name: cp(0x09b8, 0x09c1, 0x09ae) + ' ' + cp(0x09b0, 0x09bf, 0x09df) },
    { label: 'Gujarati', name: cp(0x0aaa, 0x0abf, 0x0aaf) + ' ' + cp(0x0ab6, 0x0abe, 0x0ab9), mayBeWide: true },
    { label: 'Tamil', name: cp(0x0b95, 0x0bc0, 0x0bb0) + ' ' + cp(0x0b9a, 0x0bc2, 0x0bb0) },
    { label: 'Sinhala', name: cp(0x0dc3, 0x0dd4, 0x0db8) + ' ' + cp(0x0db4, 0x0dd2, 0x0dba) },
    { label: 'Tibetan stacks', name: cp(0x0f66, 0x0f92, 0x0fb2, 0x0f7c, 0x0f63) + ' ' + cp(0x0f56, 0x0f40, 0x0fb2, 0x0f0b, 0x0f64) },
    { label: 'Burmese', name: cp(0x1019, 0x1031, 0x102c, 0x1004, 0x103a) + ' ' + cp(0x1000, 0x103c, 0x100a, 0x103a), mayBeWide: true },
    { label: 'Khmer', name: cp(0x179f, 0x17bb, 0x1781) + ' ' + cp(0x1782, 0x17d2, 0x179a, 0x17b8) },
    { label: 'Arabic', name: cp(0x0645, 0x062d) + ' ' + cp(0x0639, 0x0644) },
    { label: 'Arabic with harakat', name: cp(0x0645, 0x064f, 0x062d) + ' ' + cp(0x0639, 0x0650, 0x0644) },
    { label: 'Hebrew', name: cp(0x05d3, 0x05d5, 0x05d3) + ' ' + cp(0x05dc, 0x05d5, 0x05d9) },
    { label: 'Hebrew with niqqud', name: cp(0x05e9, 0x05c1, 0x05b8, 0x05dc) + ' ' + cp(0x05d9, 0x05b4, 0x05d5) },
    { label: 'CJK', name: cp(0x738b) + ' ' + cp(0x5c0f, 0x660e) },
    { label: 'Japanese kana', name: cp(0x3084, 0x307e) + ' ' + cp(0x30d1, 0x30f3) },
    { label: 'Hangul', name: cp(0xae40) + ' ' + cp(0xbbfc, 0xc218) },
];

/**
 * The ways CSS clips what it draws (an overflow, containment, a clip path, a mask, a filter's region),
 * and the value that turns each off.
 */
const CLIP_OFF = [
    ['overflow', 'visible'], ['overflow-x', 'visible'], ['overflow-y', 'visible'],
    ['contain', 'none'], ['content-visibility', 'visible'],
    ['clip-path', 'none'], ['-webkit-clip-path', 'none'], ['clip', 'auto'],
    ['mask', 'none'], ['-webkit-mask', 'none'], ['-webkit-mask-box-image', 'none'], ['mask-border', 'none'],
    ['filter', 'none'], ['backdrop-filter', 'none'],
];

/**
 * The same for pseudo-elements, which take no inline style, and their content emptied. In a cascade layer
 * named before any other (its sheet goes first in the page), so its !important outranks every other
 * stylesheet's, layered or not.
 */
const PSEUDO_OFF = `@layer avatar-clip-check {
[data-case]::before, [data-case]::after, [data-case] *::before, [data-case] *::after {
${CLIP_OFF.map(([p, v]) => `    ${p}: ${v} !important;`).join('\n')}
    content: none !important;
}
}`;

const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json',
    '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
    '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json',
};

/** Serves the built Storybook on 127.0.0.1 (its stories are ES modules, which file:// loads unreliably). */
function serve(rootDir) {
    return new Promise((done) => {
        const server = createServer((req, res) => {
            let urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
            if (urlPath.endsWith('/')) urlPath += 'index.html';
            const file = resolve(join(rootDir, urlPath));
            if (!file.startsWith(rootDir)) {
                res.writeHead(403);
                res.end();
                return;
            }
            try {
                const data = readFileSync(file);
                res.writeHead(200, { 'content-type': MIME[extname(file).toLowerCase()] || 'application/octet-stream' });
                res.end(data);
            } catch {
                res.writeHead(404);
                res.end();
            }
        });
        server.listen(0, '127.0.0.1', () => done({
            origin: `http://127.0.0.1:${server.address().port}`,
            close: () => new Promise((r) => server.close(r)),
        }));
    });
}

/** Lets fonts load and two frames paint. */
async function settle(page) {
    await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    });
}

/** A capture taken again until two in a row agree, so a late glyph or font can't decide the result. */
async function steadyShot(page, clip) {
    const shoot = () => page.screenshot({ clip, animations: 'disabled', caret: 'hide' });
    let last = await shoot();
    for (let i = 0; i < 8; i++) {
        await settle(page);
        const next = await shoot();
        if (next.equals(last)) return next;
        last = next;
    }
    throw new Error('the avatar never looked the same twice in a row');
}

/** Number of pixels that differ at all; -1 when the images differ in size. */
function differing(a, b) {
    const p = PNG.sync.read(a);
    const q = PNG.sync.read(b);
    if (p.width !== q.width || p.height !== q.height) return -1;
    let n = 0;
    for (let i = 0; i < p.data.length; i += 4) {
        if (p.data[i] !== q.data[i] || p.data[i + 1] !== q.data[i + 1] || p.data[i + 2] !== q.data[i + 2] || p.data[i + 3] !== q.data[i + 3]) n++;
    }
    return n;
}

/**
 * How far, in device pixels, the initials' ink reaches past the edge of the space inside the circle (the box
 * inside its border, rounded as the circle's corners round it, which is where the circle clips); negative
 * when it stays inside. The pixels where the unclipped capture and the one with the initials hidden differ
 * are the ink.
 */
function inkPast(unclipped, hidden, inside) {
    const p = PNG.sync.read(unclipped);
    const q = PNG.sync.read(hidden);
    const { left, top, right, bottom, radius } = inside;
    let past = -Infinity;
    for (let y = 0; y < p.height; y++) {
        for (let x = 0; x < p.width; x++) {
            const i = (p.width * y + x) << 2;
            if (p.data[i] === q.data[i] && p.data[i + 1] === q.data[i + 1] && p.data[i + 2] === q.data[i + 2] && p.data[i + 3] === q.data[i + 3]) continue;
            // The pixel's centre, against the rounded box: its distance from the nearest point of the box
            // shrunk by the radius, less the radius.
            const cx = x + 0.5;
            const cy = y + 0.5;
            const dx = cx - Math.min(Math.max(cx, left + radius), right - radius);
            const dy = cy - Math.min(Math.max(cy, top + radius), bottom - radius);
            past = Math.max(past, Math.hypot(dx, dy) - radius);
        }
    }
    return Math.round(past * 10) / 10;
}

/** Words for how far the ink reaches. */
const reach = (past) => (past > 0 ? `its ink ${past} device pixels past the circle's edge` : 'its ink at the circle\'s edge');

/** The circle's box, the space inside it (and the radius of its corners there), and what it shows. */
function measure(page, key) {
    return page.evaluate((key) => {
        const circle = document.querySelector(`[data-case="${key}"]`);
        if (!circle) return null;
        const text = circle.firstElementChild;
        const r = circle.getBoundingClientRect();
        const outerRadius = Math.min(parseFloat(getComputedStyle(circle).borderTopLeftRadius) || 0, r.width / 2, r.height / 2);
        return {
            box: { x: r.x, y: r.y, width: r.width, height: r.height },
            inside: {
                left: circle.clientLeft, top: circle.clientTop, width: circle.clientWidth, height: circle.clientHeight,
                radius: Math.max(0, outerRadius - Math.max(circle.clientLeft, circle.clientTop)),
            },
            boxWide: !!text && text.scrollWidth > circle.clientWidth,
            shows: text ? text.textContent : '',
        };
    }, key);
}

/** Sets the declarations inline, with !important, on the circle, everything inside it and around it up to the body. */
function setInline(page, key, declarations, within) {
    return page.evaluate(({ key, declarations, within }) => {
        const circle = document.querySelector(`[data-case="${key}"]`);
        const elements = [...circle.querySelectorAll('*')];
        if (!within) {
            elements.push(circle);
            for (let a = circle.parentElement; a && a !== document.body; a = a.parentElement) elements.push(a);
        }
        const saved = (window.__avatarClipCheckSaved ??= new Map());
        for (const el of elements) {
            if (!saved.has(el)) saved.set(el, el.getAttribute('style'));
            for (const [p, v] of declarations) el.style.setProperty(p, v, 'important');
        }
    }, { key, declarations, within });
}

/** Puts every inline style back as it was and takes the pseudo-elements' sheet off. */
function restore(page) {
    return page.evaluate(() => {
        const saved = window.__avatarClipCheckSaved;
        if (saved) {
            for (const [el, style] of saved) {
                if (style === null) el.removeAttribute('style');
                else el.setAttribute('style', style);
            }
            saved.clear();
        }
        document.querySelectorAll('style[data-avatar-clip-check]').forEach((s) => s.remove());
    });
}

/** Captures one avatar as built, with every clip off, and with every clip off and its initials hidden. */
async function capture(page, key) {
    await settle(page);
    const before = await measure(page, key);
    if (!before) throw new Error(`no avatar for ${key}`);
    const clip = { x: before.box.x - PAD, y: before.box.y - PAD, width: before.box.width + 2 * PAD, height: before.box.height + 2 * PAD };
    const built = await steadyShot(page, clip);
    try {
        await setInline(page, key, CLIP_OFF, false);
        await page.evaluate((css) => {
            const sheet = document.createElement('style');
            sheet.setAttribute('data-avatar-clip-check', '');
            sheet.textContent = css;
            document.head.insertBefore(sheet, document.head.firstChild);
        }, PSEUDO_OFF);
        await settle(page);
        const after = await measure(page, key);
        const unclipped = await steadyShot(page, clip);
        await setInline(page, key, [['visibility', 'hidden']], true);
        await settle(page);
        const hidden = await steadyShot(page, clip);
        const { inside } = before;
        const left = (PAD + inside.left) * SCALE;
        const top = (PAD + inside.top) * SCALE;
        const past = inkPast(unclipped, hidden, {
            left, top, right: left + inside.width * SCALE, bottom: top + inside.height * SCALE, radius: inside.radius * SCALE,
        });
        const moved = JSON.stringify(after.box) !== JSON.stringify(before.box);
        // The clip's own edge is anti-aliased, shading the device pixel inside it: ink that close reaches it.
        return { built, unclipped, hidden, past, wide: before.boxWide || past > -1, moved, inside: before.inside.width, shows: before.shows };
    } finally {
        await restore(page);
    }
}

async function main() {
    if (!existsSync(join(STORYBOOK_DIR, 'iframe.html'))) {
        console.error(`No built Storybook at ${STORYBOOK_DIR}. Run: npm run build-storybook`);
        process.exit(2);
    }
    const server = await serve(STORYBOOK_DIR);
    const browser = await chromium.launch({ headless: true });
    const failures = [];
    const fail = (line, why) => {
        failures.push(`${line}: ${why}`);
        console.log(`  FAIL ${line}: ${why}`);
    };
    const write = (key, shots) => {
        mkdirSync(SHOT_DIR, { recursive: true });
        const file = key.replace(/[^\w]+/g, '-');
        for (const [kind, png] of Object.entries(shots)) writeFileSync(join(SHOT_DIR, `${file}.${kind}.png`), png);
    };
    let compared = 0;
    let reported = 0;
    try {
        const page = await browser.newPage({ deviceScaleFactor: SCALE });

        // 1. The clip turned off reaches the circle: a character wider than it looks different without it.
        await page.goto(`${server.origin}/iframe.html?id=${WIDE_STORY}&viewMode=story`);
        await page.waitForSelector('[data-case]', { timeout: 30000 });
        const wideKeys = await page.$$eval('[data-case]', (els) => els.map((el) => el.getAttribute('data-case')));
        let provedOn = 0;
        for (const key of wideKeys) {
            const shot = await capture(page, key);
            if (!shot.wide) {
                console.log(`  -    wide ${key}: not wider than its circle here, so it can't show the clip`);
                continue;
            }
            const n = differing(shot.built, shot.unclipped);
            if (n === 0) {
                fail(`wide ${key}`, 'the same with the clip off: the circle doesn\'t clip it, or turning clips off didn\'t reach the circle (the check would be blind)');
                write(`wide ${key}`, { clipped: shot.built, unclipped: shot.unclipped });
            } else {
                provedOn++;
                console.log(`  ok   wide ${key}: clipped (${n} pixels differ with the clip off)`);
            }
        }
        if (provedOn === 0) fail('WideCharacters', 'no character was wider than its circle, so nothing showed the check can see a clip');

        // 2. Each case: initials that fit look the same with and without the clip.
        await page.goto(`${server.origin}/iframe.html?id=${DEFAULT_STORY}&viewMode=story`);
        await page.waitForSelector('[role="img"]', { timeout: 30000 });
        let n = 0;
        for (const size of ['sm', 'md']) {
            for (const c of NAMES) {
                const key = `${size}-${++n}`;
                const line = `${size} ${c.label}`;
                await page.evaluate(async ({ storyId, key, name, initials, size }) => {
                    window.__STORYBOOK_ADDONS_CHANNEL__.emit('updateStoryArgs', {
                        storyId,
                        updatedArgs: { name, initials, size, 'data-case': key },
                    });
                    const deadline = Date.now() + 10000;
                    while (Date.now() < deadline) {
                        const el = document.querySelector(`[data-case="${key}"]`);
                        if (el && el.getAttribute('aria-label') === name) return;
                        await new Promise((r) => setTimeout(r, 20));
                    }
                    throw new Error(`the story didn't render ${key}`);
                }, { storyId: DEFAULT_STORY, key, name: c.name, initials: c.initials ?? null, size });
                const shot = await capture(page, key);
                if (shot.inside !== INSIDE[size]) {
                    fail(line, `the space inside its circle is ${shot.inside}px, not ${size}'s ${INSIDE[size]}px (the story didn't take the size, or the circle changed: update INSIDE if that is meant)`);
                    continue;
                }
                if (c.initials !== undefined && shot.shows !== c.initials) {
                    fail(line, `shows ${JSON.stringify(shot.shows)}, not the initials given`);
                    continue;
                }
                if (shot.moved) {
                    fail(line, 'turning the clip off moved the avatar, so the two captures can\'t be compared');
                    continue;
                }
                if (differing(shot.built, shot.hidden) === 0) {
                    fail(line, 'its initials draw nothing');
                    write(line, { built: shot.built, hidden: shot.hidden });
                    continue;
                }
                if (c.mayBeWide && shot.wide) {
                    reported++;
                    console.log(`  -    ${line}: wider than its circle here (${reach(shot.past)}), so the circle cuts the end, as designed; not compared`);
                    continue;
                }
                compared++;
                const d = differing(shot.built, shot.unclipped);
                if (d === 0) {
                    console.log(`  ok   ${line}`);
                    continue;
                }
                const why = d === -1 ? 'the captures differ in size' : `${d} pixels differ with the clip off`;
                fail(line, shot.wide
                    ? `past its circle here (${reach(shot.past)}), so the circle cuts it (${why})`
                    : `a clip cut it, or a pseudo-element drew over it (${why})`);
                write(line, { clipped: shot.built, unclipped: shot.unclipped });
            }
        }
        console.log(`\n${compared} cases compared, ${reported} wider than the circle here and reported; ${browser.version()} (headless)`);
    } finally {
        await browser.close();
        await server.close();
    }
    if (failures.length) {
        console.log(`\nFAILED ${failures.length}:\n` + failures.map((f) => `  - ${f}`).join('\n') + `\nCaptures: ${SHOT_DIR}`);
        process.exit(1);
    }
    console.log('Every check holds: no clip cuts initials that fit inside the circle.');
}

main().catch((e) => {
    console.error(e);
    process.exit(2);
});
