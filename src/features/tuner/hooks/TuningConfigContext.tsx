/**
 * React context and provider managing the in-progress editing draft for creating
 * or modifying a tuning configuration before committing changes to `useTunerStore`.
 */
import {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  ReactNode,
} from 'react';

import { createUuidV9 } from '../services/uuidV9';
import { useTunerStore } from '../stores/useTunerStore';
import {
  type TuningConfig,
  type TuningConfigDraft,
  type TuningStringDraft,
} from '../types';

interface TuningConfigContextValue {
  draft: TuningConfigDraft | null;
  isDirty: boolean;
  validationErrors: string[];
  baseConfigId: string | null;
  isNew: boolean;
  createDraft: (baseConfigId: string | null) => void;
  updateDraft: <K extends keyof TuningConfigDraft>(
    field: K,
    value: TuningConfigDraft[K],
  ) => void;
  updateStringDraft: (
    stringId: string,
    field: keyof TuningStringDraft,
    value: TuningStringDraft[keyof TuningStringDraft],
  ) => void;
  addStringDraft: () => void;
  removeStringDraft: (stringId: string) => void;
  reorderStringDraft: (fromIndex: number, toIndex: number) => void;
  validateDraft: () => void;
  discardDraft: () => void;
  saveDraft: (options?: { asNew?: boolean; overwrite?: boolean }) => void;
  getValidationErrors: () => string[];
}

const TuningConfigContext = createContext<TuningConfigContextValue | null>(null);

function tuningConfigToDraft(
  config: TuningConfig | null,
  baseConfigId: string | null,
): TuningConfigDraft {
  const isNew = config === null;
  const strings: TuningStringDraft[] = isNew
    ? []
    : config.strings.map((tuningString) => ({
        ...tuningString,
        targetFrequency: tuningString.targetFrequency.toString(),
      }));

  return {
    id: isNew ? createUuidV9() : config.id,
    instrumentId: config?.instrumentId ?? 'guitar',
    name: config?.name ?? '',
    type: config?.type ?? 'custom',
    isProtected: config?.isProtected ?? false,
    strings,
    baseConfigId,
    isDirty: false,
    validationErrors: [],
    isNew,
  };
}

function draftToTuningConfig(draft: TuningConfigDraft): TuningConfig {
  return {
    id: draft.id,
    instrumentId: draft.instrumentId,
    name: draft.name,
    type: draft.type,
    isProtected: draft.isProtected,
    strings: draft.strings
      .filter((stringDraft) => !stringDraft.isDeleted)
      .map((stringDraft, index) => ({
        id: stringDraft.id,
        label: stringDraft.label,
        targetFrequency: parseFloat(stringDraft.targetFrequency),
        customNoteName: stringDraft.customNoteName,
        order: index,
      })),
    createdAt: draft.isNew ? Date.now() : Date.now(),
    updatedAt: Date.now(),
  };
}

function validateDraft(draft: TuningConfigDraft): string[] {
  const errors: string[] = [];

  if (draft.name.trim().length === 0) {
    errors.push('Configuration name is required');
  }

  if (draft.instrumentId.trim().length === 0) {
    errors.push('Instrument is required');
  }

  if (draft.strings.length === 0) {
    errors.push('At least one string is required');
  }

  if (draft.strings.length > 24) {
    errors.push('Maximum 24 strings allowed');
  }

  draft.strings.forEach((stringDraft, index) => {
    if (stringDraft.isDeleted) {
      return;
    }

    if (stringDraft.label.trim().length === 0) {
      errors.push(`String ${index + 1}: label is required`);
    }

    const frequency = parseFloat(stringDraft.targetFrequency);
    if (
      !Number.isFinite(frequency) ||
      frequency <= 0 ||
      frequency >= 20_000
    ) {
      errors.push(
        `String ${index + 1}: frequency must be a positive finite number less than 20000`,
      );
    }
  });

  return errors;
}

/**
 * Context provider owning transient tuning-configuration draft state, validation,
 * and persistence dispatch to `useTunerStore`.
 */
export function TuningConfigProvider({ children }: { children: ReactNode }) {
  const {
    tuningConfigs,
    addTuningConfig,
    updateTuningConfig,
  } = useTunerStore();

  const [draft, setDraft] = useState<TuningConfigDraft | null>(null);

  const createDraft = useCallback(
    (baseConfigId: string | null) => {
      let baseConfig: TuningConfig | null = null;
      if (baseConfigId !== null) {
        baseConfig = tuningConfigs.find((c) => c.id === baseConfigId) ?? null;
      }
      setDraft(tuningConfigToDraft(baseConfig, baseConfigId));
    },
    [tuningConfigs],
  );

  const updateDraft = useCallback(
    <K extends keyof TuningConfigDraft>(field: K, value: TuningConfigDraft[K]) => {
      setDraft((currentDraft) => {
        if (!currentDraft) {
          return null;
        }
        return { ...currentDraft, [field]: value, isDirty: true };
      });
    },
    [],
  );

  const updateStringDraft = useCallback(
    (
      stringId: string,
      field: keyof TuningStringDraft,
      value: TuningStringDraft[keyof TuningStringDraft],
    ) => {
      setDraft((currentDraft) => {
        if (!currentDraft) {
          return null;
        }
        return {
          ...currentDraft,
          strings: currentDraft.strings.map((stringDraft) =>
            stringDraft.id === stringId ? { ...stringDraft, [field]: value } : stringDraft,
          ),
          isDirty: true,
        };
      });
    },
    [],
  );

  const addStringDraft = useCallback(() => {
    setDraft((currentDraft) => {
      if (!currentDraft) {
        return null;
      }
      const newString: TuningStringDraft = {
        id: createUuidV9(),
        label: '',
        targetFrequency: '',
        customNoteName: '',
        order: currentDraft.strings.length,
        isNew: true,
      };
      return {
        ...currentDraft,
        strings: [...currentDraft.strings, newString],
        isDirty: true,
      };
    });
  }, []);

  const removeStringDraft = useCallback((stringId: string) => {
    setDraft((currentDraft) => {
      if (!currentDraft) {
        return null;
      }
      const stringDraft = currentDraft.strings.find((s) => s.id === stringId);
      if (!stringDraft) {
        return currentDraft;
      }
      // Mark as soft-deleted in the draft; deleted rows are stripped when converting to TuningConfig on save.
      return {
        ...currentDraft,
        strings: currentDraft.strings.map((s) =>
          s.id === stringId ? { ...s, isDeleted: true } : s,
        ),
        isDirty: true,
      };
    });
  }, []);

  const reorderStringDraft = useCallback(
    (fromIndex: number, toIndex: number) => {
      setDraft((currentDraft) => {
        if (!currentDraft) {
          return null;
        }
        const strings = [...currentDraft.strings];
        const movedArray = strings.splice(fromIndex, 1);
        const moved = movedArray[0];
        if (moved) {
          strings.splice(toIndex, 0, moved);
        }
        return {
          ...currentDraft,
          strings: strings.map((stringDraft, index) => ({
            ...stringDraft,
            order: index,
          })),
          isDirty: true,
        };
      });
    },
    [],
  );

  const validateDraftState = useCallback(() => {
    setDraft((currentDraft) => {
      if (!currentDraft) {
        return null;
      }
      const errors = validateDraft(currentDraft);
      return { ...currentDraft, validationErrors: errors };
    });
  }, []);

  const discardDraft = useCallback(() => {
    setDraft(null);
  }, []);

  // Ref to track if we've processed a pending save to avoid infinite loops
  const pendingSaveRef = useRef<{
    config: TuningConfig;
    asNew: boolean;
    overwrite: boolean;
    baseConfigId: string | null;
  } | null>(null);

  const saveDraft = useCallback(
    (options?: { asNew?: boolean; overwrite?: boolean }) => {
      const { asNew = false, overwrite = false } = options ?? {};

      setDraft((currentDraft) => {
        if (!currentDraft) {
          return null;
        }

        const errors = validateDraft(currentDraft);
        if (errors.length > 0) {
          return { ...currentDraft, validationErrors: errors };
        }

        const config = draftToTuningConfig(currentDraft);
        const baseConfigId = currentDraft.baseConfigId;

        // Store the pending save in ref to be processed by useEffect
        pendingSaveRef.current = { config, asNew, overwrite, baseConfigId };

        // Return draft with a flag to trigger useEffect
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        return { ...currentDraft, _savePending: true };
      });
    },
    [],
  );

  // Process pending save after state update
  useEffect(() => {
    if (draft?._savePending && pendingSaveRef.current) {
      const { config, asNew, overwrite, baseConfigId } = pendingSaveRef.current;
      pendingSaveRef.current = null;

      // Clear the pending flag
      setDraft((currentDraft) => {
        if (!currentDraft || !currentDraft._savePending) {
          return currentDraft;
        }
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { _savePending, ...rest } = currentDraft;
        return rest;
      });

      // Perform the actual save operations
      if (baseConfigId === null || asNew) {
        addTuningConfig({
          instrumentId: config.instrumentId,
          name: config.name,
          strings: config.strings,
        });
        // Clear the draft after successful save
        setDraft(null);
      } else if (overwrite) {
        const baseConfig = tuningConfigs.find((c) => c.id === baseConfigId);
        if (baseConfig && baseConfig.type === 'default') {
          setDraft((currentDraft) => {
            if (!currentDraft) return null;
            return { ...currentDraft, validationErrors: ['Cannot overwrite a default configuration'] };
          });
          // Don't clear draft - validation error should be shown
        } else {
          updateTuningConfig(baseConfigId, {
            instrumentId: config.instrumentId,
            name: config.name,
            strings: config.strings,
          });
          // Clear the draft after successful save
          setDraft(null);
        }
      } else {
        addTuningConfig({
          instrumentId: config.instrumentId,
          name: config.name,
          strings: config.strings,
        });
        // Clear the draft after successful save
        setDraft(null);
      }
    }
  }, [draft, addTuningConfig, updateTuningConfig, tuningConfigs]);

  const getValidationErrors = useCallback((): string[] => {
    return draft?.validationErrors ?? [];
  }, [draft]);

  const value = useMemo<TuningConfigContextValue>(
    () => ({
      draft,
      isDirty: draft?.isDirty ?? false,
      validationErrors: draft?.validationErrors ?? [],
      baseConfigId: draft?.baseConfigId ?? null,
      isNew: draft?.isNew ?? false,
      createDraft,
      updateDraft,
      updateStringDraft,
      addStringDraft,
      removeStringDraft,
      reorderStringDraft,
      validateDraft: validateDraftState,
      discardDraft,
      saveDraft,
      getValidationErrors,
    }),
    [
      draft,
      createDraft,
      updateDraft,
      updateStringDraft,
      addStringDraft,
      removeStringDraft,
      reorderStringDraft,
      validateDraftState,
      discardDraft,
      saveDraft,
      getValidationErrors,
    ],
  );

  return (
    <TuningConfigContext.Provider value={value}>
      {children}
    </TuningConfigContext.Provider>
  );
}

/**
 * Returns the active tuning-configuration draft context.
 *
 * @throws {Error} When called outside a {@link TuningConfigProvider}.
 */
export function useTuningConfig(): TuningConfigContextValue {
  const context = useContext(TuningConfigContext);
  if (!context) {
    throw new Error('useTuningConfig must be used within a TuningConfigProvider');
  }
  return context;
}