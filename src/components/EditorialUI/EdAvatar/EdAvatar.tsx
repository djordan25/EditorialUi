import { forwardRef, type HTMLAttributes } from 'react';
import styles from './EdAvatar.module.scss';

export type EdAvatarSize = 'sm' | 'md';

export interface EdAvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
    /** The person's name. Drives the initials and the accessible name. */
    name: string;
    /**
     * Explicit initials (their first 2 characters a person sees are shown, each
     * whole: an emoji, a flag or an accented letter is never cut, and white
     * space and invisible characters are passed over); derived from `name` when
     * omitted or when they hold no character a person sees.
     */
    initials?: string;
    /** `sm` 22px (default — rows, toolbars) or `md` 28px. */
    size?: EdAvatarSize;
}

type GraphemeSegmenter = { segment(text: string): Iterable<{ segment: string }> };
type GraphemeSegmenterCtor = new (locales?: string, options?: { granularity: 'grapheme' }) => GraphemeSegmenter;

let cachedSegmenter: { ctor: GraphemeSegmenterCtor; segmenter: GraphemeSegmenter } | null = null;

/**
 * The browser's grapheme segmenter, made on first use (so importing the
 * avatar never needs `Intl`, and a polyfill loaded later is used), or null
 * where there is none. `Intl.Segmenter` is ES2022, so it is read loosely.
 */
function graphemeSegmenter(): GraphemeSegmenter | null {
    const ctor = typeof Intl === 'undefined' ? undefined : (Intl as unknown as { Segmenter?: GraphemeSegmenterCtor }).Segmenter;
    if (!ctor) return null;
    if (cachedSegmenter?.ctor !== ctor) cachedSegmenter = { ctor, segmenter: new ctor(undefined, { granularity: 'grapheme' }) };
    return cachedSegmenter.segmenter;
}

/**
 * A character no one sees as an initial: white space, a control or format
 * character (a left-to-right mark, a zero-width space, a word joiner, a
 * zero-width joiner on its own), a combining mark alone, or half of a
 * surrogate pair alone. A combining mark or a joiner inside a character (an
 * accented letter, a family emoji) is part of that character, not alone.
 */
function unseen(character: string): boolean {
    const first = character.codePointAt(0) ?? 0;
    if (first >= 0xd800 && first <= 0xdfff) return true;
    return /^[\s\p{Cc}\p{Cf}\p{M}]/u.test(character);
}

/**
 * A character upper-cased on its own. Where its upper case is longer (a sharp
 * s is "SS", the fi ligature "FI") it stays as it is, so one initial never
 * becomes two.
 */
function upper(character: string): string {
    const upperCase = character.toUpperCase();
    return upperCase.length === character.length ? upperCase : character;
}

/**
 * The first `count` characters of a text a person sees (graphemes), so an
 * emoji, a flag, a skin-tone or family emoji and a letter with a combining
 * accent each stay whole, passing over what no one sees (`unseen`). Where the
 * browser lacks `Intl.Segmenter`, code points: an emoji written as one code
 * point stays whole and nothing is ever half of a UTF-16 surrogate pair.
 * Reads only as far as it needs.
 */
function leadingCharacters(text: string, count: number): string {
    // Printable ASCII has a grapheme break between every two characters and
    // none of it is unseen, so when the first `count + 1` units are all
    // printable ASCII the first `count` units are the first `count` characters.
    if (/^[\x21-\x7E]*$/.test(text.slice(0, count + 1))) return text.slice(0, count);
    const segmenter = graphemeSegmenter();
    let out = '';
    let n = 0;
    const take = (character: string): boolean => {
        if (unseen(character)) return false;
        out += character;
        return ++n === count;
    };
    if (segmenter) {
        for (const { segment } of segmenter.segment(text)) if (take(segment)) break;
    } else {
        for (const codePoint of text) if (take(codePoint)) break;
    }
    return out;
}

/**
 * "Anika Rao" → "AR"; "Priya" → "P"; empty → "?". Each initial is a word's
 * first character a person sees, upper-cased on its own.
 */
export function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    const first = parts.length > 0 ? upper(leadingCharacters(parts[0], 1)) : '';
    const last = parts.length > 1 ? upper(leadingCharacters(parts[parts.length - 1], 1)) : '';
    return first + last || '?';
}

/**
 * EdAvatar — a person as initials in a circle. No photos: the ledger look keeps
 * people as quiet as the rest of the data.
 *
 *   <EdAvatar name="Anika Rao" />
 *   <EdAvatar name="Henrik Lindqvist" size="md" />
 */
export const EdAvatar = forwardRef<HTMLSpanElement, EdAvatarProps>(function EdAvatar(
    { name, initials, size = 'sm', className, ...rest },
    ref,
) {
    const text = leadingCharacters(initials ?? '', 2) || initialsOf(name);
    return (
        <span
            ref={ref}
            role="img"
            aria-label={name}
            title={name}
            className={[styles.root, size === 'md' ? styles.md : styles.sm, className].filter(Boolean).join(' ')}
            {...rest}
        >
            <span aria-hidden="true" className={styles.text}>{text}</span>
        </span>
    );
});
