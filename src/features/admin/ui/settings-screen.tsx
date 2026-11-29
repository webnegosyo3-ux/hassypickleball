'use client'

import { useId, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { AdminPageHeader, AdminScreen, CARD } from './primitives'
import type { Result } from '@/lib/api/result'
import type { Club } from '@/lib/repositories/mappers'

export interface SettingsScreenProps {
  readonly club: Club
  /** Only admins can write `clubs`; plain staff see the values read-only. */
  readonly canEdit: boolean
  readonly onSave: (payload: unknown) => Promise<Result<Club>>
  readonly onBookingsLockChange: (locked: boolean) => Promise<Result<Club>>
}

const FIELD =
  'h-10 rounded-xl border border-line-strong bg-surface px-3 text-[14px] text-ink ' +
  'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-navy-mid ' +
  'disabled:bg-surface-alt disabled:text-muted'
const AREA = FIELD.replace('h-10', 'min-h-24 py-2')
const LABEL = 'text-[13px] font-semibold text-ink'

/** Postgres returns "06:00:00"; a time input wants "06:00". 24:00 (midnight) displays as 00:00. */
const toTimeInput = (time: string) => {
  if (time.startsWith('24:00')) return '00:00'
  return time.slice(0, 5)
}

type FormState = {
  name: string
  phone: string
  opensAt: string
  closesAt: string
  slotMinutes: string
  minDurationMinutes: string
  maxDurationMinutes: string
  cancellationWindowHours: string
  groupBookingNote: string
}

function toFormState(club: Club): FormState {
  return {
    name: club.name,
    phone: club.phone ?? '',
    opensAt: toTimeInput(club.opensAt),
    closesAt: toTimeInput(club.closesAt),
    slotMinutes: String(club.slotMinutes),
    minDurationMinutes: String(club.minDurationMinutes),
    maxDurationMinutes: String(club.maxDurationMinutes),
    cancellationWindowHours: String(club.cancellationWindowHours),
    groupBookingNote: club.groupBookingNote ?? '',
  }
}

export function SettingsScreen({
  club,
  canEdit,
  onSave,
  onBookingsLockChange,
}: SettingsScreenProps) {
  const router = useRouter()
  const prefix = useId()
  const [form, setForm] = useState<FormState>(() => toFormState(club))
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [lockError, setLockError] = useState<string | null>(null)
  const [lockMessage, setLockMessage] = useState<string | null>(null)
  const [isLockPending, startLockTransition] = useTransition()

  function update<K extends keyof FormState>(key: K, value: FormState[K]): void {
    setSaved(false)
    setForm((current) => ({ ...current, [key]: value }))
  }

  function handleBookingsLockChange(): void {
    const locked = !club.bookingsLocked
    setLockError(null)
    setLockMessage(null)

    startLockTransition(async () => {
      const result = await onBookingsLockChange(locked)

      if (!result.success) {
        setLockError(result.error)
        return
      }

      setLockMessage(locked ? 'Online bookings are now paused.' : 'Online bookings are now open.')
      router.refresh()
    })
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setError(null)
    setSaved(false)

    startTransition(async () => {
      const result = await onSave({
        name: form.name,
        phone: form.phone,
        opensAt: form.opensAt,
        closesAt: form.closesAt === '00:00' ? '24:00' : form.closesAt,
        slotMinutes: Number(form.slotMinutes),
        minDurationMinutes: Number(form.minDurationMinutes),
        maxDurationMinutes: Number(form.maxDurationMinutes),
        cancellationWindowHours: Number(form.cancellationWindowHours),
        groupBookingNote: form.groupBookingNote,
      })

      if (!result.success) {
        setError(result.error)
        return
      }

      setForm(toFormState(result.data))
      setSaved(true)
      router.refresh()
    })
  }

  const field = (key: keyof FormState) => ({
    id: `${prefix}-${key}`,
    value: form[key],
    disabled: !canEdit,
    onChange: (
      event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>,
    ) => update(key, event.target.value),
  })

  return (
    <AdminScreen>
      <AdminPageHeader
        title="Settings"
        subtitle="Club details and booking rules shown across the website"
      />

      <section
        aria-label="Online booking access"
        className={`${CARD} mb-5 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="m-0 text-[16px] font-bold text-ink">Online bookings</h2>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] ${
                club.bookingsLocked ? 'bg-danger-bg text-danger' : 'bg-lime-soft text-olive'
              }`}
            >
              {club.bookingsLocked ? 'Paused' : 'Open'}
            </span>
          </div>
          <p className="mt-1.5 max-w-[62ch] text-[13px] text-muted">
            Pause new reservations and reschedules without changing existing bookings. Customers
            will see a temporary pause notice instead of bookable times.
          </p>
          {lockError ? (
            <p role="alert" className="mt-2 text-[13px] font-semibold text-danger">
              {lockError}
            </p>
          ) : null}
          {lockMessage ? (
            <p role="status" className="mt-2 text-[13px] font-semibold text-olive">
              {lockMessage}
            </p>
          ) : null}
        </div>
        {canEdit ? (
          <Button
            variant={club.bookingsLocked ? 'primary' : 'danger'}
            isPending={isLockPending}
            onClick={handleBookingsLockChange}
            className="flex-none"
          >
            {club.bookingsLocked ? 'Reopen bookings' : 'Pause bookings'}
          </Button>
        ) : null}
      </section>

      <form onSubmit={handleSubmit} className={`${CARD} grid gap-4 p-5 sm:grid-cols-2`}>
        {!canEdit ? (
          <p className="m-0 text-[13px] text-muted sm:col-span-2">
            Only an administrator can change these settings.
          </p>
        ) : null}

        <Field
          id={`${prefix}-name`}
          label="Club name"
          hint="Shown in the header, footer and emails."
        >
          <input {...field('name')} required maxLength={120} className={FIELD} />
        </Field>

        <Field id={`${prefix}-phone`} label="Desk phone" hint="Shown on court pages.">
          <input {...field('phone')} type="tel" maxLength={40} className={FIELD} />
        </Field>

        <Field id={`${prefix}-opensAt`} label="Opens at">
          <input {...field('opensAt')} type="time" required className={FIELD} />
        </Field>

        <Field
          id={`${prefix}-closesAt`}
          label="Closes at"
          hint="Times at or before opening mean the next morning: 01:00 keeps the courts open past midnight and sells a 12:00 AM start. Note: 12:00 is noon."
        >
          <input {...field('closesAt')} type="time" required className={FIELD} />
        </Field>

        <Field id={`${prefix}-slotMinutes`} label="Booking slot length">
          <select {...field('slotMinutes')} className={FIELD}>
            <option value="15">15 minutes</option>
            <option value="30">30 minutes</option>
            <option value="60">60 minutes</option>
          </select>
        </Field>

        <Field
          id={`${prefix}-cancellationWindowHours`}
          label="Free cancellation window (hours)"
          hint="Hours before start that a guest can still cancel free of charge."
        >
          <input
            {...field('cancellationWindowHours')}
            type="number"
            min={0}
            max={168}
            required
            className={FIELD}
          />
        </Field>

        <Field
          id={`${prefix}-minDurationMinutes`}
          label="Shortest booking (minutes)"
          hint="Sessions are sold in whole hours: 60, 120, 180 or 240."
        >
          <input
            {...field('minDurationMinutes')}
            type="number"
            min={60}
            step={60}
            required
            className={FIELD}
          />
        </Field>

        <Field id={`${prefix}-maxDurationMinutes`} label="Longest booking (minutes)">
          <input
            {...field('maxDurationMinutes')}
            type="number"
            min={60}
            step={60}
            required
            className={FIELD}
          />
        </Field>

        <Field
          id={`${prefix}-groupBookingNote`}
          label="Group booking note"
          hint="Shown on court pages, e.g. how to book for leagues or events."
          className="sm:col-span-2"
        >
          <textarea {...field('groupBookingNote')} maxLength={1000} className={AREA} />
        </Field>

        {error ? (
          <p role="alert" className="m-0 text-[13px] text-danger sm:col-span-2">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="m-0 text-[13px] font-semibold text-olive sm:col-span-2">
            Settings saved.
          </p>
        ) : null}

        {canEdit ? (
          <div className="sm:col-span-2">
            <Button type="submit" isPending={isPending}>
              Save settings
            </Button>
          </div>
        ) : null}
      </form>
    </AdminScreen>
  )
}

function Field({
  id,
  label,
  hint,
  className = '',
  children,
}: {
  readonly id: string
  readonly label: string
  readonly hint?: string
  readonly className?: string
  readonly children: React.ReactNode
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {hint ? <p className="m-0 text-[12px] text-subtle">{hint}</p> : null}
    </div>
  )
}
