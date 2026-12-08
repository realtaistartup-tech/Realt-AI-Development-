"use client";

import { useEffect, useState } from "react";

import {
  personalPlaces,
  pickCategories,
  type LifestyleProfile,
  type NearbyCategory,
  type TravelMode,
} from "./categories";
import { findNearby, findOnline, findPersonalPlace, sortByDistance, type NearbyPlace } from "./find-nearby";

/** How far the slower online search looks for places the map tiles lack (gyms, hospitals). */
const ONLINE_RADIUS_KM = 15;

export type NearbyStatus = "found" | "searching" | "none" | "unavailable" | "notFound";

/** One row in the panel: a kind of place or one of the person's own addresses. */
export interface NearbyItem {
  id: string;
  category: NearbyCategory;
  /** The person's own name for the place ("Mamma"), or empty. */
  label: string;
  status: NearbyStatus;
  place: NearbyPlace | null;
}

export interface NearbyState {
  items: NearbyItem[];
  /** Search radius for "none within X km". */
  radiusKm: number;
  loading: boolean;
  failed: boolean;
}

const EMPTY: NearbyState = { items: [], radiusKm: 0, loading: false, failed: false };

function withPlace(items: NearbyItem[], id: string, status: NearbyStatus, place: NearbyPlace | null): NearbyItem[] {
  return items.map((item) => (item.id === id ? { ...item, status, place } : item));
}

/** Found places first, closest first; the rest keep their order. */
export function sortItems(items: NearbyItem[]): NearbyItem[] {
  const found = sortByDistance(items.flatMap((item) => (item.place ? [item.place] : [])));
  const order = new Map(found.map((place, index) => [place.id, index]));
  return [...items].sort((a, b) => (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity));
}

/**
 * Looks up places around a home while `enabled` (the full-screen map is open):
 * kinds of places from the map tiles first (fast), then online for kinds the
 * tiles lack, and the person's own addresses from the chat. Only the answers
 * that change the result trigger a new search.
 */
export function useNearby(
  enabled: boolean,
  latitude: number,
  longitude: number,
  profile: LifestyleProfile,
  travel: TravelMode,
): NearbyState {
  const hobbies = profile?.hobbies ?? "";
  const transport = profile?.transport ?? "";
  const parking = profile?.parking ?? "";
  const workAddress = profile?.workAddress ?? "";
  const networkAddress = profile?.networkAddress ?? "";
  const hobbyAddress = profile?.hobbyAddress ?? "";
  const [state, setState] = useState<NearbyState>(EMPTY);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const answers = { hobbies, transport, parking, workAddress, networkAddress, hobbyAddress };
    const home: [number, number] = [longitude, latitude];
    const categories = pickCategories(answers);
    const personal = personalPlaces(answers);
    const update = (change: (items: NearbyItem[]) => NearbyItem[]) =>
      setState((previous) => ({ ...previous, items: sortItems(change(previous.items)) }));

    setState({
      items: [
        ...personal.map((place) => ({ ...place, status: "searching" as const, place: null })),
        ...categories.map((category) => ({ id: category.id, category, label: "", status: "searching" as const, place: null })),
      ],
      radiusKm: 0,
      loading: true,
      failed: false,
    });

    async function searchKinds() {
      const result = await findNearby(home, categories, travel, controller.signal);
      const online = result.missing.filter((category) => category.osmTag);
      setState((previous) => ({ ...previous, loading: false, radiusKm: result.searchRadiusKm }));
      update((items) => {
        let next = items;
        for (const place of result.places) next = withPlace(next, place.id, "found", place);
        for (const category of result.missing) {
          if (!category.osmTag) next = withPlace(next, category.id, "none", null);
        }
        return next;
      });
      if (online.length === 0) return;

      const found = await findOnline(home, online, travel, ONLINE_RADIUS_KM, controller.signal);
      setState((previous) => ({ ...previous, radiusKm: Math.max(previous.radiusKm, ONLINE_RADIUS_KM) }));
      update((items) => {
        let next = items;
        for (const category of online) {
          const place = found?.find((item) => item.id === category.id) ?? null;
          next = withPlace(next, category.id, place ? "found" : found ? "none" : "unavailable", place);
        }
        return next;
      });
    }

    async function searchAddresses() {
      // One at a time: the address search allows one request per second.
      for (const own of personal) {
        const place = await findPersonalPlace(own, home, travel, controller.signal);
        update((items) => withPlace(items, own.id, place ? "found" : "notFound", place));
      }
    }

    const failed = () => {
      if (!controller.signal.aborted) setState((previous) => ({ ...previous, loading: false, failed: true }));
    };
    searchKinds().catch(failed);
    searchAddresses().catch(() => {
      if (controller.signal.aborted) return;
      const ownIds = new Set(personal.map((place) => place.id));
      update((items) =>
        items.map((item) => (ownIds.has(item.id) && item.status === "searching" ? { ...item, status: "unavailable" } : item)),
      );
    });
    return () => controller.abort();
  }, [enabled, latitude, longitude, hobbies, transport, parking, workAddress, networkAddress, hobbyAddress, travel]);

  return state;
}
