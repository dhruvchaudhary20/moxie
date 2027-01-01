import type { ImageSourcePropType } from "react-native";

export type StretchMediaKey =
  | "neck-rolls"
  | "shoulder-shrugs"
  | "overhead-reach"
  | "side-stretch";

export type StretchMediaAsset = {
  key: StretchMediaKey;
  title: string;
  cue: string;
  video: unknown;
  guide: unknown;
};

export function hasMediaSource(source: unknown): source is ImageSourcePropType {
  if (typeof source === "number" && source > 0) return true;
  if (typeof source === "string" && source.length > 0) return true;
  if (source && typeof source === "object") {
    const obj = source as { uri?: string; default?: string };
    return Boolean(
      (typeof obj.uri === "string" && obj.uri.length > 0) ||
        (typeof obj.default === "string" && obj.default.length > 0),
    );
  }
  return false;
}

export const stretchMedia: StretchMediaAsset[] = [
  {
    key: "neck-rolls",
    title: "Neck Rolls",
    cue: "Slowly tilt your head side to side and drop your shoulders away from your ears.",
    video: require("../../media/stretch-neck-rolls.mp4"),
    guide: require("../../media/stretch-neck-rolls.png"),
  },
  {
    key: "shoulder-shrugs",
    title: "Shoulder Shrugs",
    cue: "Lift both shoulders gently toward your ears, pause, and roll them back down.",
    video: require("../../media/stretch-shoulder-shrugs.mp4"),
    guide: require("../../media/stretch-shoulder-shrugs.png"),
  },
  {
    key: "overhead-reach",
    title: "Overhead Reach",
    cue: "Reach one or both arms upward and lengthen comfortably through your spine.",
    video: require("../../media/stretch-overhead-reach.mp4"),
    guide: require("../../media/stretch-overhead-reach.png"),
  },
  {
    key: "side-stretch",
    title: "Standing Side Stretch",
    cue: "Lean gently left, then right, breathing smoothly and stopping if anything hurts.",
    video: require("../../media/stretch-side-stretch.mp4"),
    guide: require("../../media/stretch-side-stretch.png"),
  },
];
