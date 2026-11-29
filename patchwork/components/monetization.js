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
//   products:     'remove_ads' | 'theme_*'
import { h } from './dom.js?v=mx268mp0';

const INTERSTITIAL_EVERY = 3;       // at most one every 3 level completions
const INTERSTITIAL_MIN_GAP = 180e3; // and at least 3 minutes apart

// Prototype provider: shows a clearly labelled placeholder instead of an ad.
const placeholderProvider = {
  name: 'placeholder',
  showInterstitial(placement) {
    console.info('[patchwork] interstitial placeholder:', placement);
    return Promise.resolve();
  },
  showRewarded(placement) {
    return new Promise((resolve) => {
      const root = document.querySelector('.pw-app') || document.body;
      const labels = { undo: 'Undo your last move', rescue_piece: 'Get rescue pieces', hint: 'See a hint' };
      const layer = h('div', { class: 'pw-modal-layer' });
      const done = (ok) => { layer.remove(); resolve(ok); };
      const claim = h('button', { class: 'pw-btn pw-btn--sky pw-btn--block', disabled: true, onclick: () => done(true) }, 'Claim reward');
      layer.append(h('div', { class: 'pw-modal', role: 'dialog', 'aria-label': 'Rewarded ad' },
        h('h2', {}, labels[placement] || 'Reward'),
        h('div', { class: 'pw-ad-box' }, h('b', {}, 'Ad placeholder'), 'In the app, a short optional video plays here.', h('div', { class: 'pw-ad-timer' }, h('i'))),
        h('div', { class: 'pw-modal-actions' }, claim, h('button', { class: 'pw-btn pw-btn--ghost pw-btn--block', onclick: () => done(false) }, 'No thanks')),
      ));
      root.append(layer);
      setTimeout(() => claim.removeAttribute('disabled'), 1600);
    });
  },
  purchase(productId) {
    console.info('[patchwork] purchase placeholder:', productId);
    return Promise.resolve(false);
  },
};

export function createMonetization(storage) {
  let provider = placeholderProvider;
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
    rewarded(placement) { return provider.showRewarded(placement); },

    async purchaseRemoveAds() {
      const ok = await provider.purchase('remove_ads');
      if (ok) { m().removeAds = true; storage.save(); }
      return ok;
    },
  };
}
