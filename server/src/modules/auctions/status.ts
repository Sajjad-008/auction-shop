export type MyStatus = "leading" | "outbid" | "won" | "lost";

export const computeMyStatus = ({
  isHighest,
  ended,
}: {
  isHighest: boolean;
  ended: boolean;
}): MyStatus => {
  if (ended) return isHighest ? "won" : "lost";
  return isHighest ? "leading" : "outbid";
};
