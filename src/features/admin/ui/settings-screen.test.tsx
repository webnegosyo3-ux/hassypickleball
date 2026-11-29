import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { club } from '../../../../test/admin-fixtures'
import { err, ok } from '@/lib/api/result'
import type { Result } from '@/lib/api/result'
import { SettingsScreen } from './settings-screen'

const router = vi.hoisted(() => ({ refresh: vi.fn() }))

vi.mock('next/navigation', () => ({ useRouter: () => router }))

function renderSettings({
  canEdit = true,
  bookingsLocked = false,
  onBookingsLockChange = vi.fn(async (locked: boolean) => ok({ ...club, bookingsLocked: locked })),
}: {
  readonly canEdit?: boolean
  readonly bookingsLocked?: boolean
  readonly onBookingsLockChange?: (locked: boolean) => Promise<Result<typeof club>>
} = {}) {
  render(
    <SettingsScreen
      club={{ ...club, bookingsLocked }}
      canEdit={canEdit}
      onSave={vi.fn(async () => ok(club))}
      onBookingsLockChange={onBookingsLockChange}
    />,
  )

  return { onBookingsLockChange }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('SettingsScreen booking access', () => {
  it('pauses new bookings immediately without submitting the rest of the settings form', async () => {
    const user = userEvent.setup()
    const { onBookingsLockChange } = renderSettings()

    await user.click(screen.getByRole('button', { name: 'Pause bookings' }))

    await waitFor(() => expect(onBookingsLockChange).toHaveBeenCalledWith(true))
    expect(await screen.findByRole('status')).toHaveTextContent('Online bookings are now paused.')
    expect(router.refresh).toHaveBeenCalled()
  })

  it('offers the reverse action while booking is paused', async () => {
    const user = userEvent.setup()
    const { onBookingsLockChange } = renderSettings({ bookingsLocked: true })

    expect(screen.getByText('Paused')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reopen bookings' }))

    await waitFor(() => expect(onBookingsLockChange).toHaveBeenCalledWith(false))
    expect(await screen.findByRole('status')).toHaveTextContent('Online bookings are now open.')
  })

  it('shows a failed pause without claiming the state changed', async () => {
    const user = userEvent.setup()
    const onBookingsLockChange = vi.fn(async () => err('Could not save. Try again.'))
    renderSettings({ onBookingsLockChange })

    await user.click(screen.getByRole('button', { name: 'Pause bookings' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not save. Try again.')
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(router.refresh).not.toHaveBeenCalled()
  })

  it('keeps booking access read-only for plain staff', () => {
    renderSettings({ canEdit: false })

    expect(screen.getByRole('region', { name: 'Online booking access' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pause bookings' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reopen bookings' })).not.toBeInTheDocument()
  })
})
