import type { Texture } from "pixi.js";

/**
 * Trial "layered koi": a fin-less body (original pectoral fins erased) plus two
 * separate pectoral-fin sprites that pivot at the root, so the fins can open /
 * scull / fold WITHOUT stretching the body texture.
 *
 * All numbers were derived offline (see scripts) in the engine's baked
 * head-right coordinate space:
 *  - attach*Frac: fin root position as a fraction of the baked body (head-right).
 *  - rootAnchor*: pivot point inside the fin PNG (fraction).
 *  - finScale*: fin sprite scale relative to the body's native pixels.
 *  - open/fold angles: PIXI radians (clockwise+); top fin points up-back,
 *    bottom fin points down-back. open = fanned out, fold = swept along body.
 * These are first-pass values meant to be nudged live.
 */
export type LayeredKoiConfig = {
  body: string;
  pecL: string;
  pecR: string;
  attachTopFrac: [number, number];
  attachBotFrac: [number, number];
  rootAnchorL: [number, number];
  rootAnchorR: [number, number];
  finScaleL: number;
  finScaleR: number;
  openTop: number;
  foldTop: number;
  openBot: number;
  foldBot: number;
};

export type FinTextures = { pecL: Texture; pecR: Texture };

const A = "/assets/koi-pond/layered-fish";

export const LAYERED_KOI: LayeredKoiConfig[] = [
  {
    body: `${A}/koiA_body.webp`, pecL: `${A}/koiA_pecL.webp`, pecR: `${A}/koiA_pecR.webp`,
    attachTopFrac: [0.6899, 0.3766], attachBotFrac: [0.6899, 0.6151],
    rootAnchorL: [0.0042, 0.5], rootAnchorR: [0.0021, 0.4988],
    finScaleL: 0.3272, finScaleR: 0.3265,
    openTop: -2.5, foldTop: -3.1, openBot: 2.5, foldBot: 3.1,
  },
  {
    body: `${A}/koiB_body.webp`, pecL: `${A}/koiB_pecL.webp`, pecR: `${A}/koiB_pecR.webp`,
    attachTopFrac: [0.6868, 0.3789], attachBotFrac: [0.6868, 0.6113],
    rootAnchorL: [0.002, 0.499], rootAnchorR: [0.002, 0.5],
    finScaleL: 0.2885, finScaleR: 0.2885,
    openTop: -2.5, foldTop: -3.1, openBot: 2.5, foldBot: 3.1,
  },
  {
    body: `${A}/koiC_body.webp`, pecL: `${A}/koiC_pecL.webp`, pecR: `${A}/koiC_pecR.webp`,
    attachTopFrac: [0.7129, 0.3804], attachBotFrac: [0.7129, 0.6148],
    rootAnchorL: [0.0023, 0.4987], rootAnchorR: [0.0023, 0.5],
    finScaleL: 0.4009, finScaleR: 0.4018,
    openTop: -2.5, foldTop: -3.1, openBot: 2.5, foldBot: 3.1,
  },
];
