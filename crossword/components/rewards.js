// Hook for rewarded hints, ready for later. No ad SDK is loaded and the default provider offers
// nothing, so the game shows no ad buttons or purchases. To add one later (e.g. AdMob in the app
// build), call setRewardProvider() with { available(): boolean, show(placement): Promise<boolean> }
// where show() resolves true only when the reward was earned. Placements: 'reveal_word' (always
// behind an ad), and 'check_word' / 'reveal_letter' (behind an ad once the 3 free hints are used).
let provider = { available: () => false, show: async () => false };

export function setRewardProvider(p) { if (p && typeof p.available === 'function' && typeof p.show === 'function') provider = p; }
export const rewards = {
  available: () => { try { return !!provider.available(); } catch { return false; } },
  show: async (placement) => { try { return !!(await provider.show(placement)); } catch { return false; } },
};
