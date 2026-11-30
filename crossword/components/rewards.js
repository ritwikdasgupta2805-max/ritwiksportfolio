// Hook for rewarded hints, ready for later. No ad SDK is loaded and the default provider offers
// nothing, so the game shows no ad buttons or purchases. To add one later, call setRewardProvider()
// with an object implementing { available(): boolean, show(): Promise<boolean> }; the hint sheet
// will then offer "Watch an ad for +1 hint" when the player runs out.
let provider = { available: () => false, show: async () => false };

export function setRewardProvider(p) { if (p && typeof p.available === 'function' && typeof p.show === 'function') provider = p; }
export const rewards = {
  available: () => { try { return !!provider.available(); } catch { return false; } },
  show: async () => { try { return !!(await provider.show()); } catch { return false; } },
};
