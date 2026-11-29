import 'server-only'

import { updateTag } from 'next/cache'
import { bookingLockSchema, clubSettingsSchema } from '@/lib/api/admin-schemas'
import { err, ok, type Result } from '@/lib/api/result'
import { invalid, withStaff } from './session'
import { updateClubBookingLock, updateClubSettings } from '@/lib/repositories/clubs'
import { CATALOG_TAG } from '@/features/courts/catalog'
import type { Club } from '@/lib/repositories/mappers'

/**
 * Club-wide settings. Admin-only: the RLS policy on `clubs` already requires
 * the admin role, so the check here is for a clear message, not the boundary.
 */
export async function saveClubSettings(input: unknown): Promise<Result<Club>> {
  const parsed = clubSettingsSchema.safeParse(input)

  if (!parsed.success) {
    return invalid(parsed.error.issues[0]?.message ?? 'Check the club settings')
  }

  const outer = await withStaff(async ({ staff, client }): Promise<Result<Club>> => {
    if (staff.role !== 'admin') {
      return err('Only an administrator can change club settings', 'FORBIDDEN')
    }

    const club = await updateClubSettings(client, staff.clubId, {
      ...parsed.data,
      phone: parsed.data.phone || null,
      groupBookingNote: parsed.data.groupBookingNote || null,
    })

    updateTag(CATALOG_TAG)

    return ok(club)
  })

  return outer.success ? outer.data : outer
}

/** Pauses or reopens new online bookings without changing any existing reservation. */
export async function setBookingsLocked(input: unknown): Promise<Result<Club>> {
  const parsed = bookingLockSchema.safeParse(input)

  if (!parsed.success) {
    return invalid('Choose whether online bookings are paused')
  }

  const outer = await withStaff(async ({ staff, client }): Promise<Result<Club>> => {
    if (staff.role !== 'admin') {
      return err('Only an administrator can change booking access', 'FORBIDDEN')
    }

    const club = await updateClubBookingLock(client, staff.clubId, parsed.data.locked)

    updateTag(CATALOG_TAG)

    return ok(club)
  })

  return outer.success ? outer.data : outer
}
