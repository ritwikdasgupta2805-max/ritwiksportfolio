/**
 * How far into the game the player is, 0 (Level 1) to 1 (Level 10, and the endless run). As it grows the path
 * sits lower (more of the sky), and the thumb buttons grow a little smaller and quieter; from Level 4 they lose
 * their words (just the pictures).
 */
export const uiProgress = (level: number) => (level <= 0 ? 1 : Math.max(0, Math.min(1, (level - 1) / 9)));
/** the buttons' size and opacity at that point (never tiny, never faint) */
export const buttonScale = (k: number) => 1 - 0.22 * k;
export const buttonOpacity = (k: number) => 1 - 0.38 * k;
/** the buttons show only their pictures (Level 4 on, and the endless run) */
export const iconsOnly = (level: number) => level <= 0 || level >= 4;
