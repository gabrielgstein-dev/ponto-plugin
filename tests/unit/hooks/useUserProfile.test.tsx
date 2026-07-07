import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act, waitFor } from '@testing-library/react'

// Onboarding é company-agnóstico (vale pro build meta E pro genérico/manual):
// controla se o overlay bloqueia o popup e persiste hasTimesheet.
const loadUserProfileSpy = vi.fn()
const updateUserProfileSpy = vi.fn()

vi.mock('../../../lib/infrastructure/user-profile-repo', () => ({
  loadUserProfile: (...a: any[]) => loadUserProfileSpy(...a),
  updateUserProfile: (...a: any[]) => updateUserProfileSpy(...a),
}))

import { useUserProfile } from '../../../lib/presentation/hooks/useUserProfile'

describe('useUserProfile (onboarding)', () => {
  beforeEach(() => {
    loadUserProfileSpy.mockReset()
    updateUserProfileSpy.mockReset()
  })

  it('pede onboarding quando o perfil não foi concluído', async () => {
    loadUserProfileSpy.mockResolvedValue({ hasTimesheet: null, onboardingCompleted: false })
    const { result } = renderHook(() => useUserProfile())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.needsOnboarding).toBe(true)
    expect(result.current.step.id).toBe('hasTimesheet')
    expect(result.current.isLastStep).toBe(true) // 1 step só
  })

  it('NÃO pede onboarding quando já concluído', async () => {
    loadUserProfileSpy.mockResolvedValue({ hasTimesheet: true, onboardingCompleted: true })
    const { result } = renderHook(() => useUserProfile())
    await waitFor(() => expect(result.current.loading).toBe(false))
    expect(result.current.needsOnboarding).toBe(false)
  })

  it('responder "Sim" conclui o onboarding e marca hasTimesheet=true', async () => {
    loadUserProfileSpy.mockResolvedValue({ hasTimesheet: null, onboardingCompleted: false })
    updateUserProfileSpy.mockImplementation(async (patch) => ({ hasTimesheet: null, onboardingCompleted: false, ...patch }))
    const { result } = renderHook(() => useUserProfile())
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => { await result.current.answer(true) })

    const patch = updateUserProfileSpy.mock.calls.at(-1)[0]
    expect(patch.hasTimesheet).toBe(true)
    expect(patch.onboardingCompleted).toBe(true)
    expect(patch.completedAt).toBeTruthy()
    expect(result.current.needsOnboarding).toBe(false)
  })

  it('responder "Não" conclui o onboarding e marca hasTimesheet=false', async () => {
    loadUserProfileSpy.mockResolvedValue({ hasTimesheet: null, onboardingCompleted: false })
    updateUserProfileSpy.mockImplementation(async (patch) => ({ hasTimesheet: null, onboardingCompleted: false, ...patch }))
    const { result } = renderHook(() => useUserProfile())
    await waitFor(() => expect(result.current.loading).toBe(false))

    await act(async () => { await result.current.answer(false) })

    const patch = updateUserProfileSpy.mock.calls.at(-1)[0]
    expect(patch.hasTimesheet).toBe(false)
    expect(patch.onboardingCompleted).toBe(true)
    expect(result.current.needsOnboarding).toBe(false)
  })
})
