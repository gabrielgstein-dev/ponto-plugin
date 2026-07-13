import { describe, it, expect, vi, beforeEach } from 'vitest';

// Build Senior/Insi: o hook deve pedir detecção ao abrir/focar o painel.
vi.mock('../../lib/domain/build-flags', () => ({ ENABLE_SENIOR_INTEGRATION: true }));

import { renderHook } from '@testing-library/react';
import { useLivePunchDetection, PANEL_ACTIVE_DETECT } from '../../lib/presentation/hooks/useLivePunchDetection';
import { mockRuntimeSendMessage } from '../setup/chrome-mock';

describe('useLivePunchDetection (build Senior)', () => {
  beforeEach(() => {
    mockRuntimeSendMessage.mockClear();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  });

  it('pede detecção ao montar o painel', () => {
    renderHook(() => useLivePunchDetection());
    expect(mockRuntimeSendMessage).toHaveBeenCalledWith({ type: PANEL_ACTIVE_DETECT });
  });

  it('pede detecção quando o painel volta a ficar visível', () => {
    renderHook(() => useLivePunchDetection());
    mockRuntimeSendMessage.mockClear();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mockRuntimeSendMessage).toHaveBeenCalledWith({ type: PANEL_ACTIVE_DETECT });
  });

  it('pede detecção ao focar a janela', () => {
    renderHook(() => useLivePunchDetection());
    mockRuntimeSendMessage.mockClear();
    window.dispatchEvent(new Event('focus'));
    expect(mockRuntimeSendMessage).toHaveBeenCalledWith({ type: PANEL_ACTIVE_DETECT });
  });
});
