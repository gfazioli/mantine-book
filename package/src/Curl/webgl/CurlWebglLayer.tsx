'use client';

import { useComputedColorScheme } from '@mantine/core';
import React, {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import type { ReflectionFold } from '../../flip/geometry';
import { CurlGlRenderer } from './glRenderer';
import { type CurlGlLease, CurlWebglPool } from './pool';
import { CurlWebglPoolContext, type CurlWebglPoolHolder } from './poolContext';
import { captureFaceTexture, describeFace, isFaceInTransition } from './snapshot';

const DEFAULT_SHADOW_RGB: [number, number, number] = [0.1, 0.1, 0.12];

/** Parse any CSS color string to [r, g, b] in 0–1 via a throwaway 1×1 canvas. */
function cssColorToRgb(color: string | undefined): [number, number, number] {
  if (!color || typeof document === 'undefined') {
    return DEFAULT_SHADOW_RGB;
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return DEFAULT_SHADOW_RGB;
  }
  ctx.fillStyle = '#1a1b1e';
  ctx.fillStyle = color; // an invalid color leaves the fallback fillStyle
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** Pixels per CSS px of the pictures and of the canvas, never more than 2. */
const getPixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);

/** Changes of a face that leave its markup as it was. */
const FACE_EVENTS = ['input', 'change', 'load', 'scroll'];

/**
 * How long (ms) a face must stay the same before its new picture is taken. The wait
 * doubles for every picture taken again, until a turn: a face that keeps changing (a
 * clock, a counter) is soon photographed only when its page is taken.
 */
const CALM = 200;

/** Last stretch of the turn over which the curl radius dives to ~0. */
const RADIUS_TAIL = 0.18;

/**
 * Drive the renderer from a fold: the crease (midpoint + direction) becomes the
 * wrap axis, so the curl follows the drag in any direction. `n` is the crease
 * normal pointing toward the grabbed edge (= −dragDir = (−creaseDir.y, creaseDir.x)).
 * Returns whether a frame was actually drawn (false while the fold is null).
 */
function renderFold(
  renderer: CurlGlRenderer,
  fold: ReflectionFold | null,
  flipped: boolean,
  width: number,
  maxRadius: number,
  shadowOpacity: number,
  shadowColor: readonly [number, number, number]
): boolean {
  if (!fold) {
    return false;
  }
  const nx = -fold.creaseDir.y;
  const ny = fold.creaseDir.x;
  const sheetLeft = flipped ? -width : 0;
  // Adaptive radius: full (rounded) at the start of the peel, shrinking as the
  // fold completes. Wrapping a cylinder lifts the page by 2r and shortens the
  // curl by ~π·r, so any residual radius at the end shows as a visible snap
  // when the DOM resting face takes over. Linear early (the full rounded
  // look), then a quadratic dive to ~0 over the last stretch: the wrap
  // CONVERGES to the exact flat reflection (r→0 == the flat fold, sub-pixel
  // lift) before the handoff, so the page "lands" with no settle jump.
  const t = fold.progress / 100;
  const shape = t < 1 - RADIUS_TAIL ? 1 - t : ((1 - t) * (1 - t)) / RADIUS_TAIL;
  const r = Math.max(0.05, maxRadius * shape);
  renderer.render(
    fold.creaseMid.x,
    fold.creaseMid.y,
    nx,
    ny,
    r,
    sheetLeft,
    shadowOpacity,
    shadowColor
  );
  return true;
}

/** What each face showed, the one at rest first, and the picture taken of it. */
interface FacePictures {
  shows: string[];
  images: HTMLImageElement[];
}

function isSame(a: string[] | undefined, b: string[] | undefined): boolean {
  return a?.length === b?.length && !!a?.every((shows, index) => shows === b?.[index]);
}

export interface CurlWebglLayerProps {
  /** Sheet width in px (play-zone is 2×). */
  width: number;
  /** Sheet height in px. */
  height: number;
  /** True while a fold is active (dragging or settling) — shows the canvas. */
  active: boolean;
  /** The active reflection fold (crease + geometry) that drives the curl. */
  fold: ReflectionFold | null;
  /** Which side the sheet rests on (false = right, true = left). */
  flipped: boolean;
  /** Curl radius in px (smaller = tighter wrap / turns sooner). */
  curlRadius: number;
  /** Self-shadow strength (0–1) shading the curl as it curves away. */
  shadowOpacity: number;
  /** Resolved CSS color the self-shadow tints toward (= shadowColor). */
  shadowColor?: string;
  /** Page background painted behind each captured face. */
  pageBackground?: string;
  /** The live resting sheet: the picture of the face at rest is taken from it. */
  restSheetRef: RefObject<HTMLDivElement | null>;
  /** The opposite face, mounted off-screen here while its picture may serve. */
  backContent: ReactNode;
  /**
   * Keep the face snapshots warm: capture eagerly at rest so a fold starts
   * with its textures ready. The Book enables this only on the two
   * top-of-stack pages (the only ones a pointer can grab — and, during a
   * riffle, the page about to step), so a 100-page book pays for 2 snapshots,
   * not 200. A cold page captures on demand when its fold starts; until that
   * frame lands the parent keeps the flat fold visible. @default true
   */
  warm?: boolean;
  /** Called when WebGL is unavailable or a snapshot taints — caller falls back. */
  onUnavailable?: () => void;
  /**
   * Reports whether the canvas holds a drawn frame for the CURRENT fold. The
   * parent keeps the DOM resting sheet visible until `true`, so the page
   * beneath never flashes through in the gap before the first WebGL frame.
   */
  onReadyChange?: (ready: boolean) => void;
}

/**
 * The opt-in WebGL "rounded" curl layer. Turns pictures of the two faces: the
 * one at rest taken from the live sheet, the opposite one from the copy mounted
 * here. They are retaken when what the faces show has changed, never because
 * React rendered again. The GPU side is a SHARED pool ({@link CurlWebglPool}):
 * inside a Book every page borrows the same renderer/canvas while it folds (one
 * context per book, not per page); a standalone page owns a local pool-of-one.
 * The canvas element is adopted into this layer's positioned mount while the
 * fold is active and parked on release. Client-only; the parent lazy-mounts it
 * so SSR / flat-mode users pay nothing.
 */
export function CurlWebglLayer(props: CurlWebglLayerProps) {
  const {
    width,
    height,
    active,
    fold,
    flipped,
    curlRadius,
    shadowOpacity,
    shadowColor,
    pageBackground,
    restSheetRef,
    backContent,
    onUnavailable,
    onReadyChange,
    warm = true,
  } = props;

  const shadowColorRgb = useMemo(() => cssColorToRgb(shadowColor), [shadowColor]);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const backRef = useRef<HTMLDivElement | null>(null);

  // Pool: the Book's shared holder, or a local pool-of-one when standalone.
  const ctxHolder = useContext(CurlWebglPoolContext);
  const localHolderRef = useRef<CurlWebglPoolHolder>({ pool: null });
  const holder = ctxHolder ?? localHolderRef.current;
  const holderRef = useRef(holder);
  holderRef.current = holder;

  // This layer's identity as a lease owner, and the live lease while folding.
  const ownerRef = useRef<symbol>(Symbol('curl-page'));
  const leaseRef = useRef<CurlGlLease | null>(null);
  // CPU-side face pictures, the one at rest first — taken while warm (or on
  // demand when the fold starts), uploaded on acquire.
  const picturesRef = useRef<FacePictures | null>(null);
  // What the pictures being taken show, `null` when none is.
  const takingRef = useRef<string[] | null>(null);
  const uploadedRef = useRef(false);
  const calmRef = useRef(CALM);
  const onUnavailableRef = useRef(onUnavailable);
  onUnavailableRef.current = onUnavailable;
  const onReadyChangeRef = useRef(onReadyChange);
  onReadyChangeRef.current = onReadyChange;

  const hasBack = backContent != null;

  // A buried page keeps no pictures: a 100-page book pays for one warm spread,
  // and paging through it does not pile up two bitmaps per visited page.
  const wanted = warm || active;
  const colorScheme = useComputedColorScheme('light', { getInitialValueInEffect: false });
  const faceKey = `${width}x${height}|${hasBack}|${flipped}|${colorScheme}`;
  const getFaces = () => [restSheetRef.current, ...(hasBack ? [backRef.current] : [])];
  const readFaces = () => getFaces().map((face) => `${faceKey}\n${describeFace(face)}`);

  // Upload the pictures to the leased renderer and draw the current fold.
  const uploadAndDraw = () => {
    const lease = leaseRef.current;
    const pictures = picturesRef.current;
    if (!lease || !pictures) {
      return;
    }
    lease.renderer.setFront(pictures.images[0]);
    lease.renderer.setBack(pictures.images[1] ?? null);
    uploadedRef.current = true;
    const drew = renderFold(
      lease.renderer,
      fold,
      flipped,
      width,
      curlRadius,
      shadowOpacity,
      shadowColorRgb
    );
    // Report ready ONLY once a frame for this fold is really on the canvas —
    // on a programmatic turn the fold itself arrives on the first rAF tick,
    // AFTER the acquire, and reporting early would blank the resting sheet
    // while the canvas is still empty (the page beneath flashed through).
    if (drew) {
      onReadyChangeRef.current?.(true);
    }
  };

  const takePictures = async (shows: string[]) => {
    takingRef.current = shows;
    const known = picturesRef.current;
    const images: HTMLImageElement[] = [];
    for (const [index, face] of getFaces().entries()) {
      const image =
        known?.shows[index] === shows[index]
          ? known.images[index]
          : face && (await captureFaceTexture(face, getPixelRatio()));
      if (takingRef.current !== shows) {
        return;
      }
      if (!image) {
        takingRef.current = null;
        onUnavailableRef.current?.();
        return;
      }
      images.push(image);
    }
    takingRef.current = null;
    picturesRef.current = { shows, images };
    latestRef.current.uploadAndDraw();
  };

  // This render's own, for the effects and for the pictures that land later.
  const latestRef = useRef({ readFaces, uploadAndDraw, takePictures });
  latestRef.current = { readFaces, uploadAndDraw, takePictures };

  // Lease lifecycle — borrow the shared renderer while the fold is active,
  // adopt its canvas into this layer's mount, release (and park) on settle.
  // Layout effect: acquire + texture upload + FIRST DRAW run before the
  // browser paints the commit that hides the DOM resting sheet, so there is
  // no gap frame where the page beneath shows through.
  useLayoutEffect(() => {
    if (!active) {
      return;
    }
    const holder = holderRef.current;
    const mount = mountRef.current;
    if (!mount) {
      return;
    }
    holder.pool ??= new CurlWebglPool();
    const owner = ownerRef.current;
    const lease = holder.pool.acquire(owner);
    if (!lease) {
      onUnavailableRef.current?.();
      return;
    }
    leaseRef.current = lease;
    const { canvas } = lease;
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    mount.appendChild(canvas);
    lease.renderer.resize(width, height, getPixelRatio());
    // The pooled canvas still holds the previous page's last frame.
    lease.renderer.clear();
    // Only pictures of what the page shows at this moment. Until the new ones
    // are taken the parent folds the live sheet, so nothing old is ever seen.
    if (isSame(picturesRef.current?.shows, latestRef.current.readFaces())) {
      latestRef.current.uploadAndDraw();
    }

    return () => {
      leaseRef.current = null;
      uploadedRef.current = false;
      onReadyChangeRef.current?.(false);
      holder.pool?.release(owner);
    };
  }, [active, width, height]);

  // A standalone page owns its local pool: reclaim the context on unmount.
  // (Inside a Book the holder comes from context and the Book disposes it.)
  useEffect(() => {
    const localHolder = localHolderRef.current;
    return () => {
      if (!ctxHolder) {
        localHolder.pool?.dispose();
        localHolder.pool = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep the pictures true to the faces: taken as soon as the page is wanted,
  // again once a change in what they show has settled, and at the start of a
  // fold that finds them old. A turn already on the canvas is left alone.
  useEffect(() => {
    if (!wanted) {
      picturesRef.current = null;
      takingRef.current = null;
      return;
    }
    if (active) {
      calmRef.current = CALM;
    }
    const faces = getFaces().filter((face) => face !== null);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const checkLater = () => {
      clearTimeout(timer);
      timer = setTimeout(check, calmRef.current);
    };
    const check = () => {
      if (uploadedRef.current) {
        return;
      }
      if (!active && faces.some(isFaceInTransition)) {
        checkLater();
        return;
      }
      const shows = latestRef.current.readFaces();
      if (!isSame(shows, takingRef.current ?? picturesRef.current?.shows)) {
        if (picturesRef.current) {
          calmRef.current *= 2;
        }
        latestRef.current.takePictures(shows);
      }
    };
    check();

    const observer = new MutationObserver(checkLater);
    for (const face of faces) {
      observer.observe(face, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      });
      for (const type of FACE_EVENTS) {
        face.addEventListener(type, checkLater, true);
      }
    }
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      for (const face of faces) {
        for (const type of FACE_EVENTS) {
          face.removeEventListener(type, checkLater, true);
        }
      }
    };
  }, [wanted, active, faceKey, restSheetRef]);

  // A picture that lands after the page is gone goes nowhere.
  useEffect(
    () => () => {
      takingRef.current = null;
    },
    []
  );

  // Draw each frame while folding (lease held + textures uploaded). This is
  // also where `ready` usually turns on: the first fold of a programmatic
  // turn lands here on the first rAF tick, right after the acquire drew
  // nothing (fold was still null) and kept the resting sheet visible.
  useEffect(() => {
    const lease = leaseRef.current;
    if (lease && active && uploadedRef.current && fold) {
      const drew = renderFold(
        lease.renderer,
        fold,
        flipped,
        width,
        curlRadius,
        shadowOpacity,
        shadowColorRgb
      );
      if (drew) {
        onReadyChangeRef.current?.(true);
      }
    }
  }, [active, fold, flipped, width, curlRadius, shadowOpacity, shadowColorRgb]);

  const captureStyle: CSSProperties = {
    position: 'absolute',
    top: 0,
    left: -99999,
    width,
    height,
    overflow: 'hidden',
    background: pageBackground ?? 'var(--curl-page-background, white)',
    pointerEvents: 'none',
  };

  return (
    <>
      {/* The opposite face, mounted while its picture may serve. Out of sight
          and out of reach: nothing in it can take the focus. */}
      {wanted && hasBack && (
        <div
          key={flipped ? 'front' : 'back'}
          ref={backRef}
          style={captureStyle}
          aria-hidden="true"
          inert
        >
          {backContent}
        </div>
      )}
      {/* Positioned mount the SHARED canvas is adopted into while folding. */}
      <div
        ref={mountRef}
        aria-hidden="true"
        style={{
          position: 'absolute',
          // Vertical headroom (single source of truth: CurlGlRenderer.PAD_RATIO)
          // so the lifted curl can extend above/below the page unclipped.
          top: -Math.round(height * CurlGlRenderer.PAD_RATIO),
          left: 0,
          width: width * 2,
          height: height + 2 * Math.round(height * CurlGlRenderer.PAD_RATIO),
          pointerEvents: 'none',
          display: active ? 'block' : 'none',
          zIndex: 6,
        }}
      />
    </>
  );
}
