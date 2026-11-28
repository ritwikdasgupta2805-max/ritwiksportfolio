/**
 * Rewarded ads: only ever ones the player chooses to watch, for something they want (never forced between levels).
 *
 *  - In the app: the native ad plugin (Capacitor AdMob: prepareRewardVideoAd / showRewardVideoAd). The reward is
 *    given only if the player watched to the end. (Ad unit ids go in AD_UNITS when the app is set up.)
 *  - On the web (testing): a stand-in screen plays instead of an ad, so every placement can be tried; it says
 *    plainly that a short video ad plays there in the app.
 */
export type AdPlacement = "second-chance" | "extra-life" | "double-arms" | "level-end";

/** the app's AdMob reward unit ids, per platform (filled in when the app is set up) */
export const AD_UNITS: Record<"ios" | "android", string> = { ios: "", android: "" };
/** the app's AdMob interstitial unit ids (the ad between levels) */
export const AD_UNITS_INTERSTITIAL: Record<"ios" | "android", string> = { ios: "", android: "" };
/** the levels after which an ad plays, as the player leaves the win card */
export const AD_AFTER_LEVELS = new Set([2, 4, 6, 8, 9, 10]);

type AdMobPlugin = {
  prepareInterstitial?: (o: { adId: string }) => Promise<unknown>;
  showInterstitial?: () => Promise<unknown>;
  prepareRewardVideoAd: (o: { adId: string }) => Promise<unknown>;
  showRewardVideoAd: () => Promise<{ type?: string; amount?: number } | undefined>;
};
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string; Plugins?: { AdMob?: AdMobPlugin } };

let webStandIn: ((p: AdPlacement) => Promise<boolean>) | null = null;
/** the web's stand-in screen registers itself here */
export function setWebStandIn(fn: ((p: AdPlacement) => Promise<boolean>) | null) {
  webStandIn = fn;
}

/** Show a rewarded ad. Resolves true only if the reward was earned (watched through). */
export async function rewarded(p: AdPlacement): Promise<boolean> {
  const cap = (globalThis as unknown as { Capacitor?: Cap }).Capacitor;
  const ad = cap?.Plugins?.AdMob;
  if (cap?.isNativePlatform?.() && ad) {
    const id = AD_UNITS[cap.getPlatform?.() === "ios" ? "ios" : "android"];
    if (!id) return false;
    try {
      await ad.prepareRewardVideoAd({ adId: id });
      const r = await ad.showRewardVideoAd();
      return !!r;
    } catch {
      return false;
    }
  }
  return webStandIn ? webStandIn(p) : false;
}

/** An ad between levels (not a reward: it simply plays, then the game carries on). Resolves when it is over. */
export async function interstitial(): Promise<void> {
  const cap = (globalThis as unknown as { Capacitor?: Cap }).Capacitor;
  const ad = cap?.Plugins?.AdMob;
  if (cap?.isNativePlatform?.() && ad?.prepareInterstitial && ad.showInterstitial) {
    const id = AD_UNITS_INTERSTITIAL[cap.getPlatform?.() === "ios" ? "ios" : "android"];
    if (!id) return;
    try {
      await ad.prepareInterstitial({ adId: id });
      await ad.showInterstitial();
    } catch {
      /* no ad to show: carry on */
    }
    return;
  }
  if (webStandIn) await webStandIn("level-end");
}
