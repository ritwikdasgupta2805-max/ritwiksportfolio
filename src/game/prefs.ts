/**
 * The player's comfort settings, read where they matter (the scene's flashes and shake, the haptics).
 * Set from the save as the game opens and whenever the settings change.
 */
export const prefs = {
  /** a calmer screen: flashes held low and the shake mostly taken out (for anyone sensitive to them) */
  calm: false,
  /** the phone's taps and buzzes on hits, kills and the story's doors */
  haptics: true,
};
