/**
 * React hook for persisting JSON-serializable state in `window.localStorage`
 * with SSR safety, graceful error fallback, and schema-version validation.
 */
import {
  useCallback,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';

import { STORAGE_VERSION } from '../features/tuner/types';

/** Tuple returned by {@link useLocalStorage}: `[value, setValue, remove]`. */
export type UseLocalStorageResult<T> = readonly [
  T,
  Dispatch<SetStateAction<T>>,
  () => void,
];

function getLocalStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isVersionedRecord(value: unknown): value is Record<string, unknown> & {
  version: unknown;
} {
  return (
    typeof value === 'object' &&
    value !== null &&
    'version' in value
  );
}

// Unversioned payloads are allowed as-is; versioned records must match STORAGE_VERSION.
function isSupportedVersion(value: unknown): boolean {
  return (
    !isVersionedRecord(value) || value.version === STORAGE_VERSION
  );
}

function readStoredValue<T>(key: string, initialValue: T): T {
  const storage = getLocalStorage();

  if (!storage) {
    return initialValue;
  }

  try {
    const storedValue = storage.getItem(key);

    if (storedValue === null) {
      return initialValue;
    }

    const parsedValue: unknown = JSON.parse(storedValue);

    if (!isSupportedVersion(parsedValue)) {
      return initialValue;
    }

    return parsedValue as T;
  } catch {
    return initialValue;
  }
}

function writeStoredValue<T>(key: string, value: T): void {
  const storage = getLocalStorage();

  if (!storage || !isSupportedVersion(value)) {
    return;
  }

  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // The in-memory value remains usable when storage is unavailable or full.
  }
}

/**
 * Synchronizes a React state slot with `localStorage` under `key`.
 * Falls back to `initialValue` on SSR, malformed JSON, storage errors, or incompatible schema versions.
 *
 * @param key - `localStorage` entry key.
 * @param initialValue - Fallback value used when storage is absent, invalid, or cleared via `remove`.
 * @returns A readonly `[value, setValue, remove]` tuple.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): UseLocalStorageResult<T> {
  const [value, setStateValue] = useState<T>(() =>
    readStoredValue(key, initialValue),
  );
  // Mirror latest value in a ref so functional updaters resolve synchronously without stale closures.
  const valueRef = useRef(value);
  const initialValueRef = useRef(initialValue);

  const setValue = useCallback<Dispatch<SetStateAction<T>>>(
    (nextValue) => {
      const resolvedValue =
        typeof nextValue === 'function'
          ? (nextValue as (previousValue: T) => T)(valueRef.current)
          : nextValue;

      valueRef.current = resolvedValue;
      setStateValue(resolvedValue);
      writeStoredValue(key, resolvedValue);
    },
    [key],
  );

  const remove = useCallback(() => {
    const storage = getLocalStorage();

    try {
      storage?.removeItem(key);
    } catch {
      // The in-memory value is still restored when removal fails.
    }

    valueRef.current = initialValueRef.current;
    setStateValue(initialValueRef.current);
  }, [key]);

  return [value, setValue, remove] as const;
}
