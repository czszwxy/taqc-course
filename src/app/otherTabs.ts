import { useEffect } from 'react';

/**
 * Several tabs of the app share one localStorage, but each persisted zustand store keeps its own copy in memory and
 * writes ALL of it on every change. Without this, a tab that was open in the background wrote its stale copy back
 * over what another tab had just saved: a solved task vanished, or a sign-out was undone and the next person's
 * progress went into the previous person's account (audit of 2026-12-11).
 * When another tab saves a store, this tab takes that copy (persist.rehydrate, which never writes back).
 */

interface PersistedStore {
  persist: { getOptions: () => { name?: string }; rehydrate: () => unknown };
}

const state = { fromOtherTab: false };

/** True while a store is taking another tab's copy: change listeners must not count it as this tab's own change. */
export const isFromOtherTab = (): boolean => state.fromOtherTab;

/** Mounted once in the app layout. A `null` key means the other tab cleared the whole storage. */
export function useOtherTabs(stores: PersistedStore[]): void {
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.storageArea !== localStorage) return;
      const changed = stores.filter((s) => e.key === null || s.persist.getOptions().name === e.key);
      state.fromOtherTab = true;
      try {
        // localStorage is synchronous, so rehydrate has finished when it returns.
        changed.forEach((s) => void s.persist.rehydrate());
      } finally {
        state.fromOtherTab = false;
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [stores]);
}
