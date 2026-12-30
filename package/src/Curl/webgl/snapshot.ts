'use client';

/**
 * Capture a live DOM node into an <img> usable as a WebGL texture.
 *
 * Uses snapdom — it renders element backgrounds, shadows and pseudo-elements
 * more faithfully than html-to-image, and emits an origin-clean data-URL image,
 * so the result uploads via `texImage2D` without tainting the GL context.
 * Imported lazily so it never enters the SSR / initial bundle; only the opt-in
 * `variant="rounded"` path loads it.
 *
 * `embedFonts: false` skips non-icon web-font inlining (which would read
 * cross-origin stylesheet cssRules and throw); text falls back to a system font
 * in the snapshot, which is fine for a page mid-curl.
 *
 * A sheet taken while it folds is cut along the crease: the picture is of the
 * whole of it.
 *
 * Returns `null` if capture fails — the caller then falls back to the DOM curl.
 */
export async function captureFaceTexture(
  node: HTMLElement,
  pixelRatio: number
): Promise<HTMLImageElement | null> {
  try {
    const { snapdom } = await import('@zumer/snapdom');
    const img = await snapdom.toPng(node, {
      dpr: pixelRatio,
      // The opaque base under the face, in the colour of its page.
      backgroundColor: getComputedStyle(node).backgroundColor || '#ffffff',
      embedFonts: false,
      plugins: [
        {
          name: 'whole-sheet',
          afterClone: ({ clone }) => clone?.style.setProperty('clip-path', 'none'),
        },
      ],
    });
    if (!img.complete) {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Curl snapshot image failed to load'));
      });
    }
    return img;
  } catch {
    return null;
  }
}

/**
 * What a face shows, as far as the DOM can tell: its paper, its markup, the
 * values of its fields, which of its pictures have arrived and how far its boxes
 * are scrolled. Two equal descriptions make the same picture.
 */
export function describeFace(node: HTMLElement | null): string {
  if (!node) {
    return '';
  }
  const { backgroundColor, backgroundImage, color } = getComputedStyle(node);
  const parts = [backgroundColor, backgroundImage, color, node.innerHTML];
  for (const element of node.querySelectorAll('input, textarea, select, img')) {
    if (element instanceof HTMLImageElement) {
      parts.push(String(element.complete));
    } else {
      const { value, checked } = element as HTMLInputElement;
      parts.push(`${value}|${checked}`);
    }
  }
  for (const { scrollLeft, scrollTop } of node.querySelectorAll('*')) {
    parts.push(scrollLeft || scrollTop ? `${scrollLeft},${scrollTop}` : '');
  }
  return parts.join('\n');
}

/** True while something in the face is on its way to a new style. */
export function isFaceInTransition(node: HTMLElement): boolean {
  return (
    typeof CSSTransition !== 'undefined' &&
    node
      .getAnimations({ subtree: true })
      .some((animation) => animation instanceof CSSTransition && animation.playState === 'running')
  );
}
