export const isServerImage = (src: string): boolean => src.startsWith("/api/");

export interface ImagePlan {
  remove: number[];
  upload: string[];
}

export const planImageChanges = (
  original: string[],
  current: string[],
): ImagePlan => {
  const kept = new Set(current);
  const remove = original
    .flatMap((src, i) => (kept.has(src) ? [] : [i + 1]))
    .reverse();
  const upload = current.filter((src) => !isServerImage(src));
  return { remove, upload };
};
