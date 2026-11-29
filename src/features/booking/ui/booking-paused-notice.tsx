import { BOOKINGS_LOCKED_MESSAGE } from '../booking-lock'

export type BookingPausedNoticeProps = {
  readonly phone?: string | null
}

/** Shown instead of bookable times while the club has paused new online reservations. */
export function BookingPausedNotice({ phone }: BookingPausedNoticeProps) {
  const phoneHref = phone?.replace(/[^\d+]/g, '')

  return (
    <section
      aria-label="Booking paused"
      className="rounded-[18px] border border-line-strong bg-surface px-5 py-8 text-center sm:px-8 sm:py-10"
    >
      <p className="m-0 text-[11.5px] font-bold uppercase tracking-[0.14em] text-olive">
        Booking paused
      </p>
      <h2 className="mt-2 font-[family-name:var(--font-display)] text-[24px] font-bold tracking-[-0.02em] sm:text-[28px]">
        Online bookings are paused
      </h2>
      <p className="mx-auto mt-3 max-w-[46ch] text-pretty text-[14.5px] text-muted">
        {BOOKINGS_LOCKED_MESSAGE}
      </p>
      <p className="mt-2 text-[13px] text-subtle">Existing reservations are unchanged.</p>
      {phone && phoneHref ? (
        <a
          href={`tel:${phoneHref}`}
          className="mt-5 inline-flex min-h-[44px] items-center rounded-[10px] bg-navy px-5 text-[14px] font-bold text-white transition hover:bg-navy-deep hover:text-white"
        >
          Call the club at {phone}
        </a>
      ) : null}
    </section>
  )
}
