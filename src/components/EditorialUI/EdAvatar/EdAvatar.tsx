import { forwardRef, type HTMLAttributes } from 'react';
import styles from './EdAvatar.module.scss';

export type EdAvatarSize = 'sm' | 'md';

export interface EdAvatarProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
    /** The person's name. Drives the initials and the accessible name. */
    name: string;
    /**
     * Explicit initials (at most 2 characters shown, each whole as a person sees
     * it: an emoji, a flag or an accented letter is never cut); derived from
     * `name` when omitted.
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
 * The first `count` characters of a text as a person sees them (graphemes),
 * so an emoji, a flag, a skin-tone or family emoji and a letter with a
 * combining accent each stay whole. Where the browser lacks `Intl.Segmenter`,
 * code points: an emoji written as one code point stays whole and nothing is
 * ever half of a UTF-16 surrogate pair. Reads only as far as it needs.
 */
function leadingGraphemes(text: string, count: number): string {
    // Printable ASCII has a grapheme break between every two characters, so
    // when the first `count + 1` units are all printable ASCII the first
    // `count` units are the first `count` graphemes.
    if (/^[\x21-\x7E]*$/.test(text.slice(0, count + 1))) return text.slice(0, count);
    const segmenter = graphemeSegmenter();
    let out = '';
    let n = 0;
    if (segmenter) {
        for (const { segment } of segmenter.segment(text)) {
            out += segment;
            if (++n === count) break;
        }
    } else {
        for (const codePoint of text) {
            out += codePoint;
            if (++n === count) break;
        }
    }
    return out;
}

/** "Anika Rao" → "AR"; "Priya" → "P"; empty → "?". Each initial is a word's first whole character. */
export function initialsOf(name: string): string {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '?';
    const first = leadingGraphemes(parts[0], 1);
    const last = parts.length > 1 ? leadingGraphemes(parts[parts.length - 1], 1) : '';
    return (first + last).toUpperCase();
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
    const text = leadingGraphemes(initials ?? initialsOf(name), 2);
    return (
        <span
            ref={ref}
            role="img"
            aria-label={name}
            title={name}
            className={[styles.root, size === 'md' ? styles.md : styles.sm, className].filter(Boolean).join(' ')}
            {...rest}
        >
            <span aria-hidden="true">{text}</span>
        </span>
    );
});
