import { render, screen } from '@testing-library/react';
import { join } from 'node:path';
import { compile } from 'sass';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { EdAvatar, initialsOf } from './EdAvatar';

// Characters made from code points here, so the source holds no emoji a tool could mangle.
const smile = String.fromCodePoint(0x1f642); // one code point, two UTF-16 units
const flag = String.fromCodePoint(0x1f1e8, 0x1f1e6); // two regional indicators
const thumb = String.fromCodePoint(0x1f44d, 0x1f3fd); // an emoji and a skin tone
const family = String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467); // joined by zero-width joiners
const acute = String.fromCharCode(0x0301); // a combining accent
// What no one sees as an initial: a left-to-right mark, a zero-width space, a word joiner, a zero-width joiner, and halves of a pair alone.
const ltrMark = String.fromCharCode(0x200e);
const zeroWidthSpace = String.fromCharCode(0x200b);
const wordJoiner = String.fromCharCode(0x2060);
const zeroWidthJoiner = String.fromCharCode(0x200d);
const deleteControl = String.fromCharCode(0x7f);
const nextLine = String.fromCharCode(0x85); // a C1 control, not white space to JavaScript
const visarga = String.fromCharCode(0x0903); // a Devanagari spacing mark
const keycap = String.fromCharCode(0x20e3); // an enclosing mark
const noBreakSpace = String.fromCharCode(0xa0);
const ideographicSpace = String.fromCharCode(0x3000);
const highHalf = String.fromCharCode(0xd83d);
const lowHalf = String.fromCharCode(0xde42);
const sharpS = String.fromCharCode(0xdf); // a sharp s, whose upper case is two letters ("SS")
const oUmlaut = String.fromCharCode(0xd6); // a capital O with a diaeresis
const fiLigature = String.fromCharCode(0xfb01); // the fi ligature, whose upper case is two letters ("FI")
/** Half of a surrogate pair left alone: what a cut by UTF-16 units leaves of an emoji. */
const hasHalf = (s: string) => /[\uD800-\uDFFF]/.test(s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, ''));
const shown = (name: string, initials?: string) => {
    const { container, unmount } = render(<EdAvatar name={name} initials={initials} />);
    const text = container.querySelector('[aria-hidden="true"]')?.textContent ?? '';
    unmount();
    return text;
};

describe('EdAvatar', () => {
    it('shows initials and names the person for assistive technology', () => {
        render(<EdAvatar name="Anika Rao" />);
        const avatar = screen.getByRole('img', { name: 'Anika Rao' });
        expect(avatar).toHaveTextContent('AR');
    });

    it('takes first and last initials, and copes with one name or none', () => {
        expect(initialsOf('Henrik Lindqvist')).toBe('HL');
        expect(initialsOf('Priya van der Berg')).toBe('PB');
        expect(initialsOf('Priya')).toBe('P');
        expect(initialsOf('  ')).toBe('?');
    });

    it('uses explicit initials, at most two characters', () => {
        render(<EdAvatar name="System" initials="SYS" />);
        expect(screen.getByRole('img', { name: 'System' })).toHaveTextContent('SY');
    });

    /* Each initial is a word's first character as a person sees it (a grapheme), never its first UTF-16 unit. */
    it('takes each word’s first whole character: an emoji, a flag, a skin tone, a family, an accent', () => {
        expect(initialsOf(smile + 'ric Doe')).toBe(smile + 'D');
        expect(initialsOf('Ann ' + smile + 'Lee')).toBe('A' + smile);
        expect(initialsOf(flag + ' Canada')).toBe(flag + 'C');
        expect(initialsOf('Sam ' + thumb + 'yes')).toBe('S' + thumb);
        expect(initialsOf(family + ' Smith')).toBe(family + 'S');
        expect(initialsOf('e' + acute + 'mile Zola')).toBe('E' + acute + 'Z');
    });

    it('shows both initials whole when a name starts a word with one', () => {
        expect(shown('Ann ' + smile + 'Lee')).toBe('A' + smile);
        expect(shown(smile + 'ric ' + smile + 'Doe')).toBe(smile + smile);
        expect(shown(flag + ' ' + flag)).toBe(flag + flag);
        expect(shown(family + ' ' + thumb)).toBe(family + thumb);
        expect(shown('e' + acute + 'mile Zola')).toBe('E' + acute + 'Z');
    });

    /* Given initials are cut to two characters as a person sees them: a letter then an emoji keeps both. */
    it('cuts given initials by whole characters, never inside one', () => {
        expect(shown('Ann Lee', 'A' + smile)).toBe('A' + smile);
        expect(shown('Ann Lee', smile + smile + smile)).toBe(smile + smile);
        expect(shown('Canada', flag + flag + 'X')).toBe(flag + flag);
        expect(shown('Sam', thumb + 'Z')).toBe(thumb + 'Z');
        expect(shown('Smiths', family + family + family)).toBe(family + family);
        expect(shown('Zola', 'E' + acute + 'ZQ')).toBe('E' + acute + 'Z');
        expect(shown('Ann Lee', 'ABC')).toBe('AB');
    });

    /* Plain letters are cut without the segmenter; a letter followed by an accent still goes through it whole. */
    it('keeps an accent with its letter at the edge of the cut', () => {
        expect(shown('Ann Lee', 'AE' + acute)).toBe('AE' + acute);
        expect(shown('Ann Lee', 'AE' + acute + 'Z')).toBe('AE' + acute);
        expect(initialsOf('Ann E' + acute + 'lise')).toBe('AE' + acute);
    });

    /* No one sees a mark, a space of no width, a joiner, a lone accent or half a pair as an initial: each word's first seen character is taken. */
    it('passes over invisible characters, a lone accent and half of a pair at a word’s start', () => {
        expect(initialsOf(ltrMark + 'Ada Lee')).toBe('AL');
        expect(initialsOf('Ada ' + ltrMark + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + zeroWidthSpace + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + wordJoiner + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + zeroWidthJoiner + 'Lee')).toBe('AL');
        expect(initialsOf(acute + 'Anna Lee')).toBe('AL');
        expect(initialsOf('Ann ' + acute + 'Lee')).toBe('AL'); // not the accent, which would sit on the A
        expect(initialsOf('Ann ' + highHalf + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + lowHalf + 'Lee')).toBe('AL');
        expect(initialsOf(zeroWidthSpace + ltrMark + wordJoiner)).toBe('?');
        expect(shown(ltrMark + 'Ada ' + zeroWidthSpace + 'Lee')).toBe('AL');
        // Every control character (DEL, a C1 control) and every kind of lone mark (spacing, enclosing), not only the common ones.
        expect(initialsOf('Ann ' + deleteControl + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + nextLine + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + visarga + 'Lee')).toBe('AL');
        expect(initialsOf('Ann ' + keycap + 'Lee')).toBe('AL');
        // A joiner or an accent inside a character is part of it, not alone.
        expect(initialsOf(family + ' Smith')).toBe(family + 'S');
        expect(initialsOf(zeroWidthJoiner + family + ' Smith')).toBe(family + 'S');
        expect(initialsOf('e' + acute + 'mile Zola')).toBe('E' + acute + 'Z');
    });

    /* Each initial is upper-cased on its own: a sharp s stays one letter rather than "SS" pushing the last initial out. */
    it('upper-cases each initial on its own, keeping one whose upper case is longer', () => {
        expect(initialsOf(sharpS + 'tefan ' + oUmlaut + 'lund')).toBe(sharpS + oUmlaut);
        expect(shown(sharpS + 'tefan ' + oUmlaut + 'lund')).toBe(sharpS + oUmlaut);
        expect(initialsOf('Ada ' + fiLigature + 'nn')).toBe('A' + fiLigature);
        expect(initialsOf('anika rao')).toBe('AR');
        expect(initialsOf('e' + acute + 'mile ' + sharpS)).toBe('E' + acute + sharpS);
    });

    /* Given initials that hold nothing a person sees fall back to the name's, never an empty circle. */
    it('falls back to the name’s initials when the given ones hold none', () => {
        expect(shown('Anika Rao', '')).toBe('AR');
        expect(shown('Anika Rao', '  ')).toBe('AR');
        expect(shown('Anika Rao', zeroWidthSpace + ltrMark)).toBe('AR');
        expect(shown('  ', '')).toBe('?');
        expect(shown('Anika Rao', ltrMark + 'XY')).toBe('XY');
        expect(shown('Anika Rao', 'X Y')).toBe('XY');
        expect(shown('Anika Rao', 'X' + noBreakSpace + 'Y')).toBe('XY');
        expect(shown('Anika Rao', 'X' + ideographicSpace + 'Y')).toBe('XY');
        expect(shown('Anika Rao', 'X' + deleteControl + 'Y')).toBe('XY'); // DEL is not printable ASCII: not cut by units
        expect(shown('Anika Rao', 'xy')).toBe('xy'); // given initials are shown as given
    });

    /*
     * A character wider than the circle (a family emoji drawn as separate figures, a Devanagari conjunct with a
     * vowel sign) is clipped by it. jsdom draws nothing, so the avatar's own stylesheet, compiled, is put on the
     * page and what it sets is read back; the clip itself is seen in a browser, in the WideCharacters story.
     */
    describe('its circle', () => {
        let sheet: HTMLStyleElement;
        beforeAll(() => {
            sheet = document.createElement('style');
            sheet.textContent = compile(join(__dirname, 'EdAvatar.module.scss')).css;
            document.head.appendChild(sheet);
        });
        afterAll(() => sheet.remove());

        it.each(['sm', 'md'] as const)('clips its initials at size %s, never wider than the circle, on one line', size => {
            const { container } = render(<EdAvatar name={family + ' Smith'} size={size} />);
            const circle = container.firstElementChild as HTMLElement;
            const text = circle.querySelector('[aria-hidden="true"]') as HTMLElement;
            expect(getComputedStyle(circle).width).toBe(size === 'md' ? '28px' : '22px'); // the stylesheet is on the page
            expect(getComputedStyle(circle).overflow).toBe('hidden');
            expect(getComputedStyle(text).maxWidth).toBe('100%');
            expect(getComputedStyle(text).minWidth).toBe('0px');
            expect(getComputedStyle(text).whiteSpace).toBe('nowrap');
            // Only the circle clips: the text's own box is one line tall, so a clip there would cut accents and the top of an emoji.
            for (const overflow of [getComputedStyle(text).overflow, getComputedStyle(text).overflowX, getComputedStyle(text).overflowY])
                expect(['', 'visible']).toContain(overflow);
        });
    });

    describe('where the browser lacks Intl.Segmenter', () => {
        const intl = globalThis.Intl;
        const segmenter = (Intl as unknown as { Segmenter?: unknown }).Segmenter;
        const set = (target: object, key: string, value: unknown) =>
            Object.defineProperty(target, key, { value, configurable: true, writable: true, enumerable: false });
        afterEach(() => {
            set(globalThis, 'Intl', intl);
            set(Intl, 'Segmenter', segmenter);
        });

        /* The fallback counts code points: never half of a surrogate pair, though a flag or a family isn't kept whole. */
        it('counts code points, never half of one', () => {
            expect(initialsOf(flag + ' Canada')).toBe(flag + 'C'); // a segmenter made first, so its going is what is tested
            set(Intl, 'Segmenter', undefined);
            expect(initialsOf(flag + ' Canada')).toBe(String.fromCodePoint(0x1f1e8) + 'C'); // a flag's first code point: the fallback ran
            expect(initialsOf('Ann ' + smile + 'Lee')).toBe('A' + smile);
            expect(initialsOf(smile + 'ric Doe')).toBe(smile + 'D');
            expect(shown('Ann Lee', 'A' + smile + 'Z')).toBe('A' + smile);
            for (const name of [flag + ' Canada', family + ' ' + family, 'Sam ' + thumb + 'yes']) expect(hasHalf(initialsOf(name))).toBe(false);
        });

        /* The fallback passes over what no one sees and upper-cases each initial on its own too. */
        it('passes over invisible characters and upper-cases each initial on its own', () => {
            set(Intl, 'Segmenter', undefined);
            expect(initialsOf(flag + ' Canada')).toBe(String.fromCodePoint(0x1f1e8) + 'C'); // the fallback ran
            expect(initialsOf(ltrMark + 'Ada ' + zeroWidthSpace + 'Lee')).toBe('AL');
            expect(initialsOf('Ann ' + wordJoiner + zeroWidthJoiner + 'Lee')).toBe('AL');
            expect(initialsOf(acute + 'Anna ' + lowHalf + highHalf + 'Lee')).toBe('AL'); // two halves, each alone
            expect(initialsOf(sharpS + 'tefan ' + oUmlaut + 'lund')).toBe(sharpS + oUmlaut);
            expect(shown('Anika Rao', zeroWidthSpace)).toBe('AR');
        });

        /* An Intl.Segmenter that arrives later (a polyfill loaded after the library) is used from then on. */
        it('uses a segmenter that arrives later', () => {
            set(Intl, 'Segmenter', undefined);
            expect(initialsOf(flag + ' Canada')).toBe(String.fromCodePoint(0x1f1e8) + 'C');
            set(Intl, 'Segmenter', segmenter);
            expect(initialsOf(flag + ' Canada')).toBe(flag + 'C');
        });

        /* With no Intl at all the avatar still works, by code points. */
        it('works where there is no Intl at all', () => {
            set(globalThis, 'Intl', undefined);
            expect(initialsOf(flag + ' Canada')).toBe(String.fromCodePoint(0x1f1e8) + 'C');
            expect(initialsOf('Ann ' + smile + 'Lee')).toBe('A' + smile);
            expect(initialsOf('Anika Rao')).toBe('AR');
        });
    });
});
