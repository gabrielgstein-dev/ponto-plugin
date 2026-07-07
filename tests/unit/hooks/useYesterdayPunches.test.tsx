import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'

// O hook agora só delega ao descriptor (company.getYesterdayPunches) e respeita
// os gates de flag. A lógica de fetch/parse vive em gp-yesterday e é coberta em
// gp-yesterday.test.ts.
const getYesterdayPunchesSpy = vi.fn()

vi.mock('#company/providers', () => ({
  company: {
    getYesterdayPunches: (...a: any[]) => getYesterdayPunchesSpy(...a),
  },
}))

const mockBuildFlags = {
  ENABLE_YESTERDAY: true,
  ENABLE_SENIOR_INTEGRATION: true,
}

vi.mock('../../../lib/domain/build-flags', () => ({
  get ENABLE_YESTERDAY() {
    return mockBuildFlags.ENABLE_YESTERDAY
  },
  get ENABLE_SENIOR_INTEGRATION() {
    return mockBuildFlags.ENABLE_SENIOR_INTEGRATION
  },
}))

import { useYesterdayPunches } from '../../../lib/presentation/hooks/useYesterdayPunches'

describe('useYesterdayPunches', () => {
  beforeEach(() => {
    getYesterdayPunchesSpy.mockReset()
    mockBuildFlags.ENABLE_YESTERDAY = true
    mockBuildFlags.ENABLE_SENIOR_INTEGRATION = true
  })

  it('returns empty and does not fetch when feature is disabled', () => {
    mockBuildFlags.ENABLE_YESTERDAY = false
    const { result } = renderHook(() => useYesterdayPunches())
    expect(result.current).toEqual([])
    expect(getYesterdayPunchesSpy).not.toHaveBeenCalled()
  })

  it('returns empty when ENABLE_SENIOR_INTEGRATION is false', () => {
    mockBuildFlags.ENABLE_SENIOR_INTEGRATION = false
    const { result } = renderHook(() => useYesterdayPunches())
    expect(result.current).toEqual([])
    expect(getYesterdayPunchesSpy).not.toHaveBeenCalled()
  })

  it('delegates to company.getYesterdayPunches and returns its result', async () => {
    getYesterdayPunchesSpy.mockResolvedValue(['08:00', '17:00'])
    const { result } = renderHook(() => useYesterdayPunches())
    await waitFor(() => expect(result.current).toEqual(['08:00', '17:00']))
    expect(getYesterdayPunchesSpy).toHaveBeenCalled()
  })

  it('stays empty when the fetch rejects', async () => {
    getYesterdayPunchesSpy.mockRejectedValue(new Error('net'))
    const { result } = renderHook(() => useYesterdayPunches())
    await waitFor(() => expect(getYesterdayPunchesSpy).toHaveBeenCalled())
    expect(result.current).toEqual([])
  })
})
