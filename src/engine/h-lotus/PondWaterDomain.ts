import { Texture } from "pixi.js";

import { makeWaterDomainPixels, WaterDomainSampler } from "./waterDomain";
import { makePondDepthMap } from "./pondDepth";

export class PondWaterDomain extends WaterDomainSampler {
  readonly maskTexture: Texture;
  readonly depthTexture: Texture;

  constructor(primaryMask: Texture, artwork: Texture) {
    const canvas = document.createElement("canvas");
    canvas.width = artwork.width;
    canvas.height = artwork.height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Cannot create the pond water domain");
    context.drawImage(primaryMask.source.resource as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    const primary = context.getImageData(0, 0, canvas.width, canvas.height);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(artwork.source.resource as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    const original = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = makeWaterDomainPixels(primary.data, original.data, canvas.width, canvas.height);
    super(pixels, canvas.width, canvas.height);
    context.putImageData(new ImageData(pixels, canvas.width, canvas.height), 0, 0);
    this.maskTexture = Texture.from(canvas);
    const depth = makePondDepthMap(pixels, canvas.width, canvas.height);
    const depthCanvas = document.createElement("canvas");
    depthCanvas.width = depth.width;
    depthCanvas.height = depth.height;
    const depthContext = depthCanvas.getContext("2d");
    if (!depthContext) throw new Error("Cannot create pond optical depth");
    depthContext.putImageData(new ImageData(depth.pixels, depth.width, depth.height), 0, 0);
    this.depthTexture = Texture.from(depthCanvas);
    this.depthTexture.source.style.scaleMode = "linear";
  }

  destroy() {
    this.maskTexture.destroy(true);
    this.depthTexture.destroy(true);
  }
}
