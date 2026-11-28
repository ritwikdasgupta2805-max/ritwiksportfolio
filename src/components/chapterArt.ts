/** each level's illustration (campaign cards, home cards, level complete); a replaced painting gets a new
 *  file name so phones do not keep showing the old one from their cache */
const REPLACED: Record<number, string> = { 9: "chapter-09-v2" };
export const chapterArt = (n: number) => `art/${REPLACED[n] ?? `chapter-${String(n).padStart(2, "0")}`}.webp`;
