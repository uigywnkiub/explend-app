import { beforeEach, describe, expect, it, vi } from 'vitest'

import { requireAuthenticatedUserId } from '@/app/lib/authenticated-user'

const { mockAuth } = vi.hoisted(() => ({ mockAuth: vi.fn() }))

vi.mock('@/auth', () => ({ auth: mockAuth }))

describe('requireAuthenticatedUserId', () => {
  beforeEach(() => {
    mockAuth.mockReset()
  })

  it('returns the session user ID when it matches the expected ID', async () => {
    mockAuth.mockResolvedValue({ user: { email: 'user@example.com' } })

    await expect(requireAuthenticatedUserId('user@example.com')).resolves.toBe(
      'user@example.com',
    )
  })

  it('returns the session user ID when no expected ID is provided', async () => {
    mockAuth.mockResolvedValue({ user: { email: 'user@example.com' } })

    await expect(requireAuthenticatedUserId()).resolves.toBe('user@example.com')
  })

  it('rejects a different expected ID', async () => {
    mockAuth.mockResolvedValue({ user: { email: 'user@example.com' } })

    await expect(
      requireAuthenticatedUserId('other@example.com'),
    ).rejects.toThrow('You are not authorized to access this account.')
  })

  it('rejects a missing expected ID when an action requires one', async () => {
    mockAuth.mockResolvedValue({ user: { email: 'user@example.com' } })

    await expect(requireAuthenticatedUserId(undefined)).rejects.toThrow(
      'You are not authorized to access this account.',
    )
  })

  it('rejects when there is no authenticated user', async () => {
    mockAuth.mockResolvedValue(null)

    await expect(requireAuthenticatedUserId()).rejects.toThrow(
      'You must be signed in.',
    )
  })
})
