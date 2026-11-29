import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BookingPausedNotice } from './booking-paused-notice'
import { BOOKINGS_LOCKED_MESSAGE } from '../booking-lock'

describe('BookingPausedNotice', () => {
  it('explains the pause and reassures customers with existing reservations', () => {
    render(<BookingPausedNotice />)

    expect(screen.getByRole('region', { name: 'Booking paused' })).toBeInTheDocument()
    expect(screen.getByText(BOOKINGS_LOCKED_MESSAGE)).toBeInTheDocument()
    expect(screen.getByText('Existing reservations are unchanged.')).toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('offers a call link using the club desk number when one is published', () => {
    render(<BookingPausedNotice phone="(02) 8123-4567" />)

    expect(screen.getByRole('link', { name: 'Call the club at (02) 8123-4567' })).toHaveAttribute(
      'href',
      'tel:0281234567',
    )
  })
})
