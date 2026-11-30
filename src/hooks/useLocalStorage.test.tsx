/**
 * Unit tests for {@link useLocalStorage}, covering read/write/remove behavior,
 * invalid JSON fallback, schema version gating, and SSR safety when `window` is undefined.
 */
import { act, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useLocalStorage } from './useLocalStorage';

const storageKey = 'tuner:instruments';

interface TestStorage {
  version: number;
  instruments: unknown[];
  activeInstrumentId: string | null;
}

const emptyStorage: TestStorage = {
  version: 2,
  instruments: [],
  activeInstrumentId: null,
};

describe('useLocalStorage', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads a stored value', () => {
    window.localStorage.setItem(storageKey, JSON.stringify(emptyStorage));

    const { result } = renderHook(() =>
      useLocalStorage(storageKey, emptyStorage),
    );

    expect(result.current[0]).toEqual(emptyStorage);
  });

  it('writes a value to LocalStorage', () => {
    const { result } = renderHook(() =>
      useLocalStorage(storageKey, emptyStorage),
    );
    const nextStorage: TestStorage = {
      version: 2,
      instruments: [],
      activeInstrumentId: 'instrument-1',
    };

    act(() => result.current[1](nextStorage));

    expect(JSON.parse(window.localStorage.getItem(storageKey) ?? '')).toEqual(
      nextStorage,
    );
  });

  it('removes the stored value and restores the initial value', () => {
    const { result } = renderHook(() =>
      useLocalStorage(storageKey, emptyStorage),
    );

    act(() => result.current[1]({ ...emptyStorage, activeInstrumentId: 'saved' }));
    act(() => result.current[2]());

    expect(window.localStorage.getItem(storageKey)).toBeNull();
    expect(result.current[0]).toEqual(emptyStorage);
  });

  it('falls back to the initial value when stored JSON is invalid', () => {
    window.localStorage.setItem(storageKey, '{invalid json');

    const { result } = renderHook(() =>
      useLocalStorage(storageKey, emptyStorage),
    );

    expect(result.current[0]).toEqual(emptyStorage);
  });

  it('falls back to the initial value for an unsupported schema version', () => {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify({ ...emptyStorage, version: 3 }),
    );

    const { result } = renderHook(() =>
      useLocalStorage(storageKey, emptyStorage),
    );

    expect(result.current[0]).toEqual(emptyStorage);
  });

  it('is safe when LocalStorage is unavailable during server rendering', () => {
    vi.stubGlobal('window', undefined);

    function StorageProbe() {
      const [storedValue] = useLocalStorage(storageKey, emptyStorage);
      return <span>{storedValue.activeInstrumentId ?? 'none'}</span>;
    }

    expect(renderToString(<StorageProbe />)).toBe('<span>none</span>');
  });
});
