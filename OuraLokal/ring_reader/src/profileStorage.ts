import { Preferences } from '@capacitor/preferences';
import { setUserProfile, validateProfile, type UserProfile } from './config/userProfile';
const KEY = 'ring_reader_profile_v1';
let loading: Promise<boolean> | undefined;
export function loadUserProfile(): Promise<boolean> {
  return loading ??= (async () => {
    const { value } = await Preferences.get({ key: KEY });
    if (!value) return false;
    try { setUserProfile(JSON.parse(value)); return true; }
    catch { return false; }
  })();
}
export async function saveUserProfile(value: unknown): Promise<UserProfile> {
  const next = validateProfile(value);
  await Preferences.set({ key: KEY, value: JSON.stringify(next) });
  setUserProfile(next);
  loading = Promise.resolve(true);
  return next;
}
