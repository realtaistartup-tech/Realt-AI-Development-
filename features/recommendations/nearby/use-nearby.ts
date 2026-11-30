"use client";

import { useEffect, useState } from "react";

import { pickCategories, travelMode, type LifestyleProfile, type NearbyCategoryId, type TravelMode } from "./categories";
import { findNearby, findOnline, sortByDistance, type NearbyResult } from "./find-nearby";

/** How far the slower online search looks for places the map tiles lack (gyms). */
const ONLINE_RADIUS_KM = 8;

export interface NearbyState {
  result: NearbyResult | null;
  loading: boolean;
  failed: boolean;
  /** Categories still being searched online. */
  pending: NearbyCategoryId[];
  /** Categories the online search couldn't reach. */
  unavailable: NearbyCategoryId[];
  mode: TravelMode;
}

const EMPTY: Omit<NearbyState, "mode"> = { result: null, loading: false, failed: false, pending: [], unavailable: [] };

/**
 * Looks up the nearest places around a home while `enabled` (the full-screen
 * map is open): first from the map tiles (fast), then online for kinds of
 * places the tiles lack. Only the answers that change the result trigger a
 * new search.
 */
export function useNearby(enabled: boolean, latitude: number, longitude: number, profile: LifestyleProfile): NearbyState {
  const hobbies = profile?.hobbies ?? "";
  const transport = profile?.transport ?? "";
  const parking = profile?.parking ?? "";
  const mode = travelMode({ hobbies, transport, parking });
  const [state, setState] = useState<Omit<NearbyState, "mode">>(EMPTY);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const answers = { hobbies, transport, parking };
    const home: [number, number] = [longitude, latitude];
    const travel = travelMode(answers);
    setState((previous) => ({ ...previous, loading: true, failed: false }));

    async function search() {
      const result = await findNearby(home, pickCategories(answers), travel, controller.signal);
      const online = result.missing.filter((category) => category.osmTag);
      setState({ result, loading: false, failed: false, pending: online.map((category) => category.id), unavailable: [] });
      if (online.length === 0) return;

      const found = await findOnline(home, online, travel, ONLINE_RADIUS_KM, controller.signal);
      setState((previous) => {
        if (!previous.result) return previous;
        if (!found) return { ...previous, pending: [], unavailable: online.map((category) => category.id) };
        const foundIds = new Set(found.map((place) => place.category.id));
        return {
          ...previous,
          pending: [],
          result: {
            places: sortByDistance([...previous.result.places, ...found]),
            missing: previous.result.missing.filter((category) => !foundIds.has(category.id)),
            searchRadiusKm: Math.max(previous.result.searchRadiusKm, ONLINE_RADIUS_KM),
          },
        };
      });
    }

    search().catch(() => {
      if (!controller.signal.aborted) setState({ ...EMPTY, failed: true });
    });
    return () => controller.abort();
  }, [enabled, latitude, longitude, hobbies, transport, parking]);

  return { ...state, mode };
}
