import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { EdAvatar, initialsOf } from './EdAvatar';

// Characters made from code points here, so the source holds no emoji a tool could mangle.
const smile = String.fromCodePoint(0x1f642); // one code point, two UTF-16 units
const flag = String.fromCodePoint(0x1f1e8, 0x1f1e6); // two regional indicators
const thumb = String.fromCodePoint(0x1f44d, 0x1f3fd); // an emoji and a skin tone
const family = String.fromCodePoint(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467); // joined by zero-width joiners
const acute = String.fromCharCode(0x0301); // a combining accent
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
