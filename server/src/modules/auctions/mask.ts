export const maskName = (name: string): string => {
  const chars = Array.from(name.trim());
  if (chars.length === 0) return "***";
  if (chars.length === 1) return `${chars[0]}***`;
  return `${chars[0]}***${chars[chars.length - 1]}`;
};
