import { cn } from '../cn';

interface IconProps {
  /** An icon from `ionicons/icons` (same set as the mobile app), e.g. `homeOutline`. */
  icon: string;
  size?: number;
  className?: string;
  /** Accessible name. Leave empty for decorative icons next to text. */
  label?: string;
}

const DATA_URL_PREFIX = 'data:image/svg+xml;utf8,';

/**
 * Ionicons styles its glyphs through CSS classes that only exist inside its own web component.
 * These are the same rules as attributes, so outline glyphs keep their strokes and open shapes.
 */
const CLASS_ATTRIBUTES: Record<string, string> = {
  ionicon: "fill='currentColor' stroke='currentColor'",
  'ionicon-fill-none': "fill='none'",
  'ionicon-stroke-width': "stroke-width='32'",
};

/** Ionicons glyphs are plain shapes; anything that could run script or load a resource is refused. */
const UNSAFE_MARKUP = /<(?!\/?(svg|path|circle|rect|ellipse|line|polyline|polygon|g)[\s>/])|\son[a-z]+\s*=|href|javascript:|url\(/i;

const markupCache = new Map<string, string>();

function toInlineSvg(icon: string): string {
  const cached = markupCache.get(icon);
  if (cached !== undefined) return cached;

  const markup = icon.startsWith(DATA_URL_PREFIX)
    ? icon
        .slice(DATA_URL_PREFIX.length)
        .replace(/class='([^']*)'/g, (_, names: string) =>
          names
            .split(' ')
            .map((name) => CLASS_ATTRIBUTES[name] ?? '')
            .join(' '),
        )
        .replace('<svg ', "<svg width='100%' height='100%' focusable='false' style='display:block' ")
    : '';
  if (!markup.startsWith('<svg ') || UNSAFE_MARKUP.test(markup)) return '';
  markupCache.set(icon, markup);
  return markup;
}

/** Ionicons glyph drawn inline in the current text colour (`text-primary` etc.), without the Ionicons web component. */
export function Icon({ icon, size = 20, className, label }: IconProps) {
  return (
    <span
      className={cn('inline-block shrink-0', className)}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      // Only plain-shape SVG data URLs (the `ionicons/icons` constants) render; anything else renders empty.
      dangerouslySetInnerHTML={{ __html: toInlineSvg(icon) }}
    />
  );
}
