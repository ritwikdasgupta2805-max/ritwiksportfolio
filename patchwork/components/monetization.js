// Monetization hooks. No ad SDKs are loaded in the browser prototype.
//
// To integrate a real SDK later (AdMob via Capacitor, AppLovin, etc.) implement the
// provider interface below and call Monetization.setProvider(provider) at boot:
//
//   provider.showInterstitial(placement) -> Promise<void>
//   provider.showRewarded(placement)     -> Promise<boolean>  (true = reward earned)
//   provider.purchase(productId)         -> Promise<boolean>
//
// Placements used by the game:
//   interstitial: 'level_complete'           (between levels only, never mid-game)
//   rewarded:     'undo' | 'rescue_piece' | 'hint'
//   products:     'remove_ads'

const INTERSTITIAL_EVERY = 3;       // at most one every 3 level completions
const INTERSTITIAL_MIN_GAP = 180e3; // and at least 3 minutes apart

// Default provider: no ads and no store. Rewarded placements report "unavailable", so the
// game simply doesn't offer them; nothing pretends to be an ad or a purchase.
const noProvider = {
  name: 'none',
  hasRewarded: false,
  showInterstitial() { return Promise.resolve(); },
  showRewarded() { return Promise.resolve(false); },
  purchase() { return Promise.resolve(false); },
};

export function createMonetization(storage) {
  let provider = noProvider;
  const m = () => storage.data.monetization;

  return {
    setProvider(p) { provider = p; },
    get providerName() { return provider.name || 'custom'; },
    adsRemoved: () => m().removeAds,

    /** Call after a level is completed. Frequency-capped; never during gameplay. */
    async afterLevel() {
      if (m().removeAds) return;
      m().levelsSinceAd += 1;
      const now = Date.now();
      if (m().levelsSinceAd >= INTERSTITIAL_EVERY && now - m().lastAdAt >= INTERSTITIAL_MIN_GAP) {
        m().levelsSinceAd = 0;
        m().lastAdAt = now;
        storage.save();
        await provider.showInterstitial('level_complete');
      } else storage.save();
    },

    /** Optional rewarded ad. Resolves true if the reward should be granted. */
    hasRewarded: () => !!provider.hasRewarded,
    rewarded(placement) { return provider.showRewarded(placement); },

    async purchaseRemoveAds() {
      const ok = await provider.purchase('remove_ads');
      if (ok) { m().removeAds = true; storage.save(); }
      return ok;
    },
  };
}
