import { describe, it, expect, beforeEach } from 'vitest';
import {
  shouldRunPanelDetect,
  resetPanelDetectThrottle,
  PANEL_DETECT_MIN_GAP_MS,
} from '../../lib/application/panel-detect-throttle';

beforeEach(resetPanelDetectThrottle);

describe('shouldRunPanelDetect — throttle da detecção do painel', () => {
  it('primeira chamada roda; repetida dentro do intervalo NÃO', () => {
    expect(shouldRunPanelDetect(1000)).toBe(true);
    expect(shouldRunPanelDetect(1000 + PANEL_DETECT_MIN_GAP_MS - 1)).toBe(false);
  });

  it('roda de novo depois do intervalo mínimo', () => {
    expect(shouldRunPanelDetect(0)).toBe(true);
    expect(shouldRunPanelDetect(PANEL_DETECT_MIN_GAP_MS)).toBe(true);
    expect(shouldRunPanelDetect(PANEL_DETECT_MIN_GAP_MS + 5)).toBe(false);
  });
});
