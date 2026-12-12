import { Composition, type CalculateMetadataFunction } from "remotion";

import {
  KoiPondTransparentWaterFx,
  type KoiPondTransparentWaterFxProps,
} from "./KoiPondTransparentWaterFx";

const transparentWebmMetadata: CalculateMetadataFunction<KoiPondTransparentWaterFxProps> = async () => {
  return {
    defaultCodec: "vp9",
    defaultVideoImageFormat: "png",
    defaultPixelFormat: "yuva420p",
  };
};

export const RemotionRoot = () => {
  return (
    <Composition
      id="KoiPondTransparentWaterFx"
      component={KoiPondTransparentWaterFx}
      durationInFrames={150}
      fps={30}
      width={1448}
      height={1024}
      defaultProps={{
        intensity: 1,
        showDebugPondMask: false,
      }}
      calculateMetadata={transparentWebmMetadata}
    />
  );
};
