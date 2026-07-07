import { describe, it, expect, vi, beforeEach } from 'vitest'

// Cobertura da lógica de fetch dos batimentos de ontem, que migrou do hook
// useYesterdayPunches para o adapter da empresa Meta (gp-yesterday). Os mesmos
// casos que antes rodavam via renderHook agora rodam direto na função.
const getGpAssertionSpy = vi.fn()
const parseGpResponseSpy = vi.fn()

vi.mock('../../lib/infrastructure/meta/gestaoponto/gp-auth', () => ({
  getGpAssertion: (...a: any[]) => getGpAssertionSpy(...a),
}))
vi.mock('../../lib/infrastructure/meta/gestaoponto/gp-provider', () => ({
  parseGpResponse: (...a: any[]) => parseGpResponseSpy(...a),
}))
vi.mock('../../lib/infrastructure/meta/gestaoponto/constants', () => ({
  GP_API_BASE: 'https://api.test/',
}))

import { getYesterdayPunches } from '../../lib/infrastructure/meta/gestaoponto/gp-yesterday'
import { mockStorageGet } from '../setup/chrome-mock'

describe('gp-yesterday / getYesterdayPunches', () => {
  beforeEach(() => {
    getGpAssertionSpy.mockReset()
    parseGpResponseSpy.mockReset()
  })

  it('returns empty when no auth', async () => {
    getGpAssertionSpy.mockResolvedValue(null)
    expect(await getYesterdayPunches()).toEqual([])
  })

  it('fetches yesterday punches and parses response', async () => {
    getGpAssertionSpy.mockResolvedValue({ assertion: 'tok', colaboradorId: '1', codigoCalculo: 'C' })
    mockStorageGet.mockResolvedValue({})
    parseGpResponseSpy.mockReturnValue(['08:00', '17:00'])
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, json: async () => ({ apuracao: [] }) } as Response)

    expect(await getYesterdayPunches()).toEqual(['08:00', '17:00'])
    expect(fetchSpy).toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('uses codigoCalculo from storage when auth has none', async () => {
    getGpAssertionSpy.mockResolvedValue({ assertion: 'tok', colaboradorId: '1', codigoCalculo: null })
    mockStorageGet.mockResolvedValue({ gestaoPontoCodigoCalculo: 'STORED' })
    parseGpResponseSpy.mockReturnValue([])
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, json: async () => ({}) } as Response)

    await getYesterdayPunches()
    expect(fetchSpy.mock.calls[0][0] as string).toContain('codigoCalculo=STORED')
    fetchSpy.mockRestore()
  })

  it('omits codigoCalculo param when neither auth nor storage have one', async () => {
    getGpAssertionSpy.mockResolvedValue({ assertion: 'tok', colaboradorId: '1', codigoCalculo: null })
    mockStorageGet.mockResolvedValue({})
    parseGpResponseSpy.mockReturnValue([])
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: true, json: async () => ({}) } as Response)

    await getYesterdayPunches()
    expect(fetchSpy.mock.calls[0][0] as string).not.toContain('codigoCalculo')
    fetchSpy.mockRestore()
  })

  it('returns empty when response is not ok', async () => {
    getGpAssertionSpy.mockResolvedValue({ assertion: 'tok', colaboradorId: '1', codigoCalculo: 'C' })
    mockStorageGet.mockResolvedValue({})
    const fetchSpy = vi
      .spyOn(global, 'fetch')
      .mockResolvedValue({ ok: false, json: async () => ({}) } as Response)

    expect(await getYesterdayPunches()).toEqual([])
    fetchSpy.mockRestore()
  })

  it('returns empty when fetch throws', async () => {
    getGpAssertionSpy.mockResolvedValue({ assertion: 'tok', colaboradorId: '1', codigoCalculo: 'C' })
    mockStorageGet.mockResolvedValue({})
    const fetchSpy = vi.spyOn(global, 'fetch').mockRejectedValue(new Error('net'))

    expect(await getYesterdayPunches()).toEqual([])
    fetchSpy.mockRestore()
  })
})
