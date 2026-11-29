import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

function reportClubTotalsColumns(migration: string): readonly string[] {
  const sql = readFileSync(resolve(process.cwd(), migration), 'utf8')
  const match = sql.match(
    /(?:create or replace function|create function) report_club_totals[\s\S]*?returns table \(([\s\S]*?)\)\s*language/i,
  )

  if (!match?.[1]) {
    throw new Error(`report_club_totals return contract not found in ${migration}`)
  }

  return match[1]
    .split(',')
    .map((column) => column.trim().split(/\s+/)[0])
    .filter((column): column is string => Boolean(column))
}

describe('database migration contracts', () => {
  it('keeps the report_club_totals row type when replacing the function', () => {
    const original = reportClubTotalsColumns('supabase/migrations/20260102000200_reporting.sql')
    const replacement = reportClubTotalsColumns(
      'supabase/migrations/20260106000000_pax_pricing_and_players.sql',
    )

    expect(replacement).toEqual(original)
  })

  it('pauses existing clubs and guards both booking write paths', () => {
    const sql = readFileSync(
      resolve(process.cwd(), 'supabase/migrations/20261129000000_booking_lock.sql'),
      'utf8',
    )

    expect(sql).toMatch(/add column bookings_locked boolean not null default false/i)
    expect(sql).toMatch(/update clubs set bookings_locked = true/i)
    expect(sql).toMatch(
      /create trigger bookings_enforce_booking_lock\s+before insert on bookings[\s\S]*?execute function enforce_club_booking_lock\(\)/i,
    )
    expect(sql).toMatch(
      /create trigger booking_courts_enforce_booking_lock\s+before insert on booking_courts[\s\S]*?execute function enforce_club_booking_lock\(\)/i,
    )
  })
})
