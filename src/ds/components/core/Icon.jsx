import React from 'react';

const CDN = 'https://unpkg.com/lucide-static@0.544.0/icons/';
const cache = {};

/** Lucide glyph inlined as real SVG so it inherits currentColor and survives image export.
 * `filled` swaps the outline's fill="none" for currentColor (e.g. solid stars in a rating picker) —
 * approximate for glyphs not designed with a filled variant, but good enough for single-tone shapes like "star". */
export function Icon({ name = 'circle', size = 20, strokeColor, filled, style, ...rest }) {
  const [svg, setSvg] = React.useState(cache[name]);
  React.useEffect(() => {
    let live = true;
    if (cache[name]) { setSvg(cache[name]); return; }
    fetch(CDN + name + '.svg').then(r => r.ok ? r.text() : '').then(t => {
      if (!t) return;
      cache[name] = t;
      if (live) setSvg(t);
    }).catch(() => { });
    return () => { live = false; };
  }, [name]);

  const box = {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    width: size, height: size, flex: '0 0 auto', color: strokeColor || 'currentColor', ...style
  };
  if (!svg) return <span aria-hidden="true" {...rest} style={box} />;
  const sized = svg.replace('width="24"', 'width="' + size + '"').replace('height="24"', 'height="' + size + '"');
  const rendered = filled ? sized.replace('fill="none"', 'fill="currentColor"') : sized;
  return <span aria-hidden="true" {...rest} style={box} dangerouslySetInnerHTML={{ __html: rendered }} />;
}
