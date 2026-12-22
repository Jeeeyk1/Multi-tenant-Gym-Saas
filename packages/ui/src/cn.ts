import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * tailwind-merge only knows Tailwind's default scales. Without these, `text-label` reads as a text colour and drops
 * `text-primary-foreground`, and a caller's `h-9` can't replace `h-control`. Keep in step with tailwind-preset.js.
 */
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ['display', 'heading', 'title', 'body', 'label', 'eyebrow'],
      radius: ['pill'],
      shadow: ['1'],
      ease: ['snappy', 'gentle', 'bouncy'],
      animate: ['fade-in', 'pop-in', 'pop-out', 'toast-in', 'toast-out', 'shimmer', 'spin-fast'],
    },
    classGroups: {
      h: [{ h: ['control', 'nav-item', 'tile'] }],
      'min-h': [{ 'min-h': ['control', 'nav-item'] }],
      duration: [{ duration: ['snappy', 'gentle', 'bouncy'] }],
    },
  },
});

/** Joins class names; later Tailwind classes win over earlier ones (e.g. a caller's `h-9` over the default `h-11`). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
