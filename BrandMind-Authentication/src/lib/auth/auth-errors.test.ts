import { describe, expect, it } from 'vitest'
import { getAuthErrorMessage } from './auth-errors'

describe('getAuthErrorMessage', () => {
  it('returns a useful message for an Error', () => {
    expect(getAuthErrorMessage(new Error('Invalid login credentials'))).toBe(
      'Invalid login credentials',
    )
  })

  it('returns a safe fallback for an unknown error', () => {
    expect(getAuthErrorMessage({ unexpected: true })).toBe(
      'Authentication failed. Please try again.',
    )
  })
})
