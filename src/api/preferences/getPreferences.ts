import type { Tags } from "../../types";
import { type FetchOptions, osmFetch } from "../_osmFetch";

export async function getPreferences(options?: FetchOptions): Promise<Tags> {
  const raw = await osmFetch<{ preferences: Tags }>(
    "/0.6/user/preferences.json",
    undefined,
    options
  );

  return raw.preferences;
}

/** gets the value of a single preference */
export async function getPreference(
  key: string,
  options?: FetchOptions
): Promise<string | undefined> {
  try {
    return osmFetch<string>(
      `/0.6/user/preferences/${encodeURIComponent(key)}`,
      undefined,
      options
    );
  } catch (ex) {
    if (ex instanceof Error && ex.cause === 404) {
      return undefined; // meets expectations
    }

    throw ex;
  }
}
