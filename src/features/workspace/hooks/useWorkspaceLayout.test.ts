/**
 * Unit tests for `useWorkspaceLayout`: default divider percentage, keyboard arrow
 * stepping and localStorage persistence, `[15, 60]` clamping, and `Home` reset.
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useWorkspaceLayout } from './useWorkspaceLayout';

describe('useWorkspaceLayout', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('defaults to 25% divider position', () => {
    const { result } = renderHook(() => useWorkspaceLayout());
    expect(result.current.dividerPosition).toBe(25);
    expect(result.current.isDragging).toBe(false);
  });

  it('adjusts divider position with keyboard arrows and persists it', () => {
    const { result } = renderHook(() => useWorkspaceLayout());

    act(() => {
      result.current.handleKeyDown({
        key: 'ArrowRight',
        shiftKey: false,
        preventDefault: () => undefined,
      } as React.KeyboardEvent<HTMLDivElement>);
    });

    expect(result.current.dividerPosition).toBe(27);

    act(() => {
      result.current.handleKeyDown({
        key: 'ArrowLeft',
        shiftKey: true,
        preventDefault: () => undefined,
      } as React.KeyboardEvent<HTMLDivElement>);
    });

    expect(result.current.dividerPosition).toBe(22);

    const { result: reloaded } = renderHook(() => useWorkspaceLayout());
    expect(reloaded.current.dividerPosition).toBe(22);
  });

  it('clamps divider position to [15, 60] and resets on Home', () => {
    const { result } = renderHook(() => useWorkspaceLayout());

    for (let i = 0; i < 20; i++) {
      act(() => {
        result.current.handleKeyDown({
          key: 'ArrowLeft',
          shiftKey: true,
          preventDefault: () => undefined,
        } as React.KeyboardEvent<HTMLDivElement>);
      });
    }
    expect(result.current.dividerPosition).toBe(15);

    act(() => {
      result.current.handleKeyDown({
        key: 'Home',
        shiftKey: false,
        preventDefault: () => undefined,
      } as React.KeyboardEvent<HTMLDivElement>);
    });
    expect(result.current.dividerPosition).toBe(25);
  });
});
