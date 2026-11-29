import { beforeEach, describe, expect, it, vi } from 'vitest'
import { club as openClub } from '../../../../test/admin-fixtures'

const getCurrentStaff = vi.fn()
const createSupabaseServerClient = vi.fn()
const updateClubBookingLock = vi.fn()
const updateClubSettings = vi.fn()
const updateTag = vi.fn()

vi.mock('next/cache', () => ({ updateTag }))
vi.mock('@/lib/auth/staff', () => ({ getCurrentStaff }))
vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient }))
vi.mock('@/lib/repositories/clubs', () => ({ updateClubBookingLock, updateClubSettings }))

const { setBookingsLocked } = await import('./club')

const ADMIN = {
  id: 'staff-1',
  userId: 'user-1',
  clubId: openClub.id,
  role: 'admin' as const,
  fullName: 'Mika Reyes',
}

beforeEach(() => {
  vi.clearAllMocks()
  getCurrentStaff.mockResolvedValue(ADMIN)
  createSupabaseServerClient.mockResolvedValue({})
  updateClubBookingLock.mockImplementation(
    async (_client: unknown, _clubId: string, locked: boolean) => ({
      ...openClub,
      bookingsLocked: locked,
    }),
  )
})

describe('setBookingsLocked', () => {
  it('pauses booking for the signed-in admin’s club and invalidates the storefront catalog', async () => {
    const result = await setBookingsLocked({ locked: true })

    expect(result).toMatchObject({ success: true, data: { bookingsLocked: true } })
    expect(updateClubBookingLock).toHaveBeenCalledWith(expect.anything(), openClub.id, true)
    expect(updateTag).toHaveBeenCalledWith('catalog')
  })

  it('reopens booking with the same admin-only control', async () => {
    const result = await setBookingsLocked({ locked: false })

    expect(result).toMatchObject({ success: true, data: { bookingsLocked: false } })
    expect(updateClubBookingLock).toHaveBeenCalledWith(expect.anything(), openClub.id, false)
  })

  it('does not let plain staff change booking access', async () => {
    getCurrentStaff.mockResolvedValue({ ...ADMIN, role: 'staff' })

    const result = await setBookingsLocked({ locked: true })

    expect(result).toMatchObject({ success: false, code: 'FORBIDDEN' })
    expect(updateClubBookingLock).not.toHaveBeenCalled()
    expect(updateTag).not.toHaveBeenCalled()
  })

  it('requires a staff session', async () => {
    getCurrentStaff.mockResolvedValue(null)

    const result = await setBookingsLocked({ locked: true })

    expect(result).toMatchObject({ success: false, code: 'UNAUTHORIZED' })
    expect(updateClubBookingLock).not.toHaveBeenCalled()
  })

  it('rejects a malformed state before looking up the session', async () => {
    const result = await setBookingsLocked({ locked: 'true' })

    expect(result).toMatchObject({ success: false, code: 'INVALID' })
    expect(getCurrentStaff).not.toHaveBeenCalled()
  })
})
