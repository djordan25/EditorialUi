import {
    forwardRef,
    useId,
    useState,
    type HTMLAttributes,
    type ReactNode,
} from 'react';
import { ChevronRight } from 'lucide-react';
import styles from './EdDisclosure.module.scss';

/**
 * `default`: a full-width mono eyebrow trigger between hairlines. `plain`: no hairlines, and an
 * inline sentence-case trigger in the brand colour (12px sans), for help text inside a form.
 */
export type EdDisclosureVariant = 'default' | 'plain';

export interface EdDisclosureProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'onToggle'> {
    /** Trigger label — mono eyebrow style, or sentence case with `variant="plain"`. */
    label: ReactNode;
    /** Look of the trigger and its rules. Default `default`. */
    variant?: EdDisclosureVariant;
    /** The hidden content. */
    children: ReactNode;
    /** Controlled open state. */
    open?: boolean;
    /** Uncontrolled initial open state. Default false. */
    defaultOpen?: boolean;
    /** Fires with the next open state on toggle. */
    onOpenChange?: (open: boolean) => void;
}

/**
 * EdDisclosure — inline show/hide for a single secondary block. Lighter than an
 * accordion (no border, no panel chrome). For 2+ related blocks use EdAccordion.
 * Don't hide default/common content — this is for the user who wants more.
 *
 *   <EdDisclosure label="Advanced metadata">
 *     <dl>…</dl>
 *   </EdDisclosure>
 */
export const EdDisclosure = forwardRef<HTMLDivElement, EdDisclosureProps>(function EdDisclosure(
    { label, children, open, defaultOpen = false, onOpenChange, variant = 'default', className, ...rest },
    ref,
) {
    const autoId = useId();
    const panelId = `ed-disc-${autoId}`;
    const [internalOpen, setInternalOpen] = useState(defaultOpen);
    const isOpen = open !== undefined ? open : internalOpen;

    const toggle = () => {
        const next = !isOpen;
        if (open === undefined) setInternalOpen(next);
        onOpenChange?.(next);
    };

    return (
        <div ref={ref} className={[styles.root, variant === 'plain' && styles.plain, className].filter(Boolean).join(' ')} {...rest}>
            <button
                type="button"
                className={styles.trigger}
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={toggle}
            >
                <ChevronRight
                    size={12}
                    strokeWidth={1.8}
                    className={[styles.chev, isOpen && styles.chevOpen].filter(Boolean).join(' ')}
                    aria-hidden
                />
                {label}
            </button>
            <div id={panelId} className={styles.panel} data-state={isOpen ? 'open' : 'closed'}>
                <div className={styles.panelInner} inert={!isOpen}>
                    {children}
                </div>
            </div>
        </div>
    );
});
