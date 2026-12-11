/**
 * Ads: rewarded ones the player chooses to watch (for lives, an extra life, more weapon uses), and a short ad
 * between some levels.
 *
 *  - In the Android app: Google AdMob, through the Capacitor AdMob plugin. A reward is given only if the player
 *    watched to the end. While ADS_TEST_MODE is on, Google's own test ads play (no earnings, no risk to the
 *    account from testers tapping them); turn it off for the public release.
 *  - On the web: a stand-in screen plays instead of an ad, so every placement can be tried.
 */
import { AdMob, InterstitialAdPluginEvents, RewardAdPluginEvents } from "@capacitor-community/admob";
import type { PluginListenerHandle } from "@capacitor/core";
import { audio } from "@/game/audio/AudioManager";

export type AdPlacement = "second-chance" | "extra-life" | "double-arms" | "level-end";

/** Google test ads (true) or real, paid ads (false). Real ads only for the public release. */
export const ADS_TEST_MODE = true;

/** KAGE's AdMob ad units (AdMob app ID ca-app-pub-7931743693437436~8042875929, in AndroidManifest.xml) */
export const AD_UNITS: Record<"ios" | "android", string> = { ios: "", android: "ca-app-pub-7931743693437436/9136465742" };
/** the ad between levels */
export const AD_UNITS_INTERSTITIAL: Record<"ios" | "android", string> = { ios: "", android: "ca-app-pub-7931743693437436/6805815873" };
/** the levels after which an ad plays, as the player leaves the win card */
export const AD_AFTER_LEVELS = new Set([2, 4, 6, 8, 9, 10]);

type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string };
function native(): "android" | "ios" | null {
  const cap = (globalThis as unknown as { Capacitor?: Cap }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.getPlatform?.() === "ios" ? "ios" : "android";
}

let ready: Promise<boolean> | null = null;
/** the player is in a region (EU/UK) where they may change their ad consent at any time (a Settings row) */
let privacyOptions = false;
export const privacyOptionsNeeded = () => privacyOptions;
/** Google's form for changing ad consent (EU/UK) */
export async function showPrivacyOptions() {
  try {
    await AdMob.showPrivacyOptionsForm();
  } catch {
    /* not available */
  }
}
/**
 * Start AdMob once (in the app): ask for consent where the law needs it (the EU/UK message set up in AdMob's
 * "Privacy & messaging"), then initialise. Safe to call many times; resolves false if ads can't run.
 */
export function initAds(): Promise<boolean> {
  if (!native()) return Promise.resolve(false);
  if (!ready) {
    ready = (async () => {
      let canRequest = true;
      try {
        let info = await AdMob.requestConsentInfo();
        if (info.isConsentFormAvailable && info.status === "REQUIRED") info = await AdMob.showConsentForm();
        privacyOptions = String(info.privacyOptionsRequirementStatus) === "REQUIRED";
        canRequest = info.canRequestAds !== false;
      } catch {
        /* no consent message configured, or offline: Google applies its own defaults */
      }
      if (!canRequest) {
        ready = null; // asked again next time
        return false;
      }
      try {
        await AdMob.initialize({ initializeForTesting: ADS_TEST_MODE });
        return true;
      } catch {
        ready = null; // try again next time
        return false;
      }
    })();
  }
  return ready;
}

let webStandIn: ((p: AdPlacement) => Promise<boolean>) | null = null;
/** the web's stand-in screen registers itself here */
export function setWebStandIn(fn: ((p: AdPlacement) => Promise<boolean>) | null) {
  webStandIn = fn;
}

type AddListener = (e: string, f: () => void) => Promise<PluginListenerHandle>;
/** listen (registered before this resolves) for the first of these plugin events; remove() takes the listeners off */
async function listen(events: string[]) {
  let fire: (ev: string) => void = () => {};
  const done = new Promise<string>((res) => (fire = res));
  const handles = await Promise.all(events.map((ev) => (AdMob.addListener as unknown as AddListener)(ev, () => fire(ev))));
  return { done, remove: () => handles.forEach((h) => void h.remove()) };
}

/** Show a rewarded ad. Resolves true only if the reward was earned (watched through). */
export async function rewarded(p: AdPlacement): Promise<boolean> {
  const platform = native();
  if (platform) {
    const id = AD_UNITS[platform];
    if (!id || !(await initAds())) return false;
    try {
      await AdMob.prepareRewardVideoAd({ adId: id, isTesting: ADS_TEST_MODE, immersiveMode: true });
    } catch {
      return false; // no ad available (offline, or none to fill)
    }
    let earned = false;
    const reward = await listen([RewardAdPluginEvents.Rewarded]);
    void reward.done.then(() => (earned = true));
    const end = await listen([RewardAdPluginEvents.Dismissed, RewardAdPluginEvents.FailedToShow]);
    audio.adBreak(true);
    try {
      // (resolves when the reward is earned; an ad closed early only fires Dismissed; a failure rejects)
      const failed = new Promise<void>((res) => void AdMob.showRewardVideoAd().then(() => (earned = true), () => res()));
      await Promise.race([end.done, failed]);
    } finally {
      audio.adBreak(false);
      reward.remove();
      end.remove();
    }
    return earned;
  }
  return webStandIn ? webStandIn(p) : false;
}

/** An ad between levels (not a reward: it simply plays, then the game carries on). Resolves when it is over. */
export async function interstitial(): Promise<void> {
  const platform = native();
  if (platform) {
    const id = AD_UNITS_INTERSTITIAL[platform];
    if (!id || !(await initAds())) return;
    try {
      await AdMob.prepareInterstitial({ adId: id, isTesting: ADS_TEST_MODE, immersiveMode: true });
    } catch {
      return; // no ad to show: carry on
    }
    const end = await listen([InterstitialAdPluginEvents.Dismissed, InterstitialAdPluginEvents.FailedToShow]);
    audio.adBreak(true);
    try {
      const failed = new Promise<void>((res) => void AdMob.showInterstitial().catch(() => res()));
      await Promise.race([end.done, failed, new Promise((r) => setTimeout(r, 120_000))]);
    } finally {
      audio.adBreak(false);
      end.remove();
    }
    return;
  }
  if (webStandIn) await webStandIn("level-end");
}
