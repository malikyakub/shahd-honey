import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AlertCircle, Loader2, Pencil, PhoneCall, Plus, Trash2, Truck } from 'lucide-react'
import {
  createDriver,
  deleteDriver,
  fetchDrivers,
  updateDriver,
  type DriverRow,
} from '../../lib/adminApi'
import {
  normalizeLocalPhoneDigits,
  phoneTelHref,
  toE164SomaliaPhone,
} from '../../lib/phone'
import { useLang } from '../../i18n/useLang'
import { PhoneInput } from '../../components/PhoneInput'
import { ConfirmModal } from '../../components/admin/ConfirmModal'

export function AdminDrivers() {
  const { t } = useLang()
  const [drivers, setDrivers] = useState<DriverRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [phoneDigits, setPhoneDigits] = useState('')
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<DriverRow | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    fetchDrivers()
      .then((list) => {
        if (mountedRef.current) setDrivers(list)
      })
      .catch((err: unknown) => {
        console.error('fetchDrivers failed:', err)
        if (mountedRef.current) setError(t.admin.drivers.loadError)
      })
      .finally(() => {
        if (mountedRef.current) setLoading(false)
      })
    return () => {
      mountedRef.current = false
    }
  }, [t.admin.drivers.loadError])

  const resetForm = () => {
    setEditingId(null)
    setName('')
    setPhoneDigits('')
    setPhoneError(null)
    setIsActive(true)
  }

  const startEdit = (driver: DriverRow) => {
    setEditingId(driver.id)
    setName(driver.name)
    setPhoneDigits(normalizeLocalPhoneDigits(driver.phone))
    setPhoneError(null)
    setIsActive(driver.is_active)
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (saving) return
    setPhoneError(null)
    setError(null)

    if (!name.trim()) {
      setError(t.admin.drivers.saveError)
      return
    }
    const e164Phone = toE164SomaliaPhone(phoneDigits)
    if (!e164Phone) {
      setPhoneError(t.checkout.errors.phone)
      return
    }

    setSaving(true)
    try {
      if (editingId) {
        const updated = await updateDriver(editingId, {
          name,
          phone: e164Phone,
          is_active: isActive,
        })
        if (mountedRef.current) {
          setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
        }
      } else {
        const created = await createDriver({
          name,
          phone: e164Phone,
          is_active: isActive,
        })
        if (mountedRef.current) {
          setDrivers((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
        }
      }
      resetForm()
    } catch (err) {
      console.error('Save driver failed:', err)
      if (mountedRef.current) setError(t.admin.drivers.saveError)
    } finally {
      if (mountedRef.current) setSaving(false)
    }
  }

  const handleToggleActive = async (driver: DriverRow) => {
    try {
      const updated = await updateDriver(driver.id, { is_active: !driver.is_active })
      if (mountedRef.current) {
        setDrivers((prev) => prev.map((d) => (d.id === updated.id ? updated : d)))
      }
    } catch (err) {
      console.error('Toggle driver failed:', err)
      if (mountedRef.current) setError(t.admin.drivers.saveError)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setSaving(true)
    setError(null)
    try {
      await deleteDriver(deleteTarget.id)
      if (mountedRef.current) {
        setDrivers((prev) => prev.filter((d) => d.id !== deleteTarget.id))
        if (editingId === deleteTarget.id) resetForm()
      }
    } catch (err) {
      console.error('Delete driver failed:', err)
      if (mountedRef.current) setError(t.admin.drivers.saveError)
    } finally {
      if (mountedRef.current) {
        setSaving(false)
        setDeleteTarget(null)
      }
    }
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-heading text-3xl font-medium text-dark sm:text-4xl">
          {t.admin.drivers.title}
        </h1>
        <p className="font-body text-xs text-dark/60 mt-1">{t.admin.drivers.subtitle}</p>
      </div>

      {error && (
        <p role="alert" className="flex items-center gap-2 rounded-[8px] border border-red-800/30 bg-red-50 px-4 py-3 font-body text-xs text-red-900">
          <AlertCircle size={16} className="shrink-0" />
          <span>{error}</span>
        </p>
      )}

      {/* Add / Edit Driver Form */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-[8px] bg-white/75 p-4 shadow-soft ring-1 ring-dark/5 sm:p-5 space-y-4"
      >
        <h2 className="font-heading text-xl font-medium text-dark">
          {editingId ? t.admin.drivers.editDriver : t.admin.drivers.addDriver}
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto] lg:items-end">
          <div>
            <label htmlFor="driver-name" className="mb-1 block font-body text-xs font-semibold uppercase tracking-wider text-dark/70">
              {t.admin.drivers.name}
            </label>
            <input
              id="driver-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field-input"
            />
          </div>

          <div>
            <label htmlFor="driver-phone" className="mb-1 block font-body text-xs font-semibold uppercase tracking-wider text-dark/70">
              {t.admin.drivers.phone}
            </label>
            <PhoneInput
              id="driver-phone"
              value={phoneDigits}
              onChange={(d) => {
                setPhoneDigits(d)
                if (phoneError) setPhoneError(null)
              }}
              placeholder={t.checkout.phonePlaceholder}
              error={phoneError ?? undefined}
              disabled={saving}
            />
            {phoneError && (
              <p id="driver-phone-error" className="mt-1 flex items-center gap-1 font-body text-xs font-medium text-red-800">
                <AlertCircle size={12} /> {phoneError}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            className={`min-h-[44px] rounded-[8px] border px-4 font-body text-xs font-semibold transition ${
              isActive
                ? 'border-emerald-300 bg-emerald-100 text-emerald-950'
                : 'border-dark/20 bg-dark/10 text-dark/70'
            }`}
          >
            {isActive ? t.admin.drivers.active : t.admin.drivers.inactive}
          </button>

          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="btn-amber min-h-[44px] px-5 text-xs">
              {saving ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
              <span>{saving ? t.admin.drivers.saving : t.admin.drivers.save}</span>
            </button>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[44px] rounded-[8px] border border-dark/20 px-4 font-body text-xs font-semibold text-dark hover:bg-pale-amber/40"
              >
                {t.admin.dashboard.cancel}
              </button>
            )}
          </div>
        </div>
      </form>

      {/* Drivers List */}
      <div className="rounded-[8px] bg-white/75 shadow-soft ring-1 ring-dark/5 overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 size={24} className="animate-spin text-amber-deep" />
          </div>
        ) : drivers.length === 0 ? (
          <div className="py-12 text-center px-4">
            <Truck size={30} className="mx-auto text-dark/30" />
            <p className="mt-2 font-body text-sm text-dark/60">{t.admin.drivers.noDrivers}</p>
          </div>
        ) : (
          <ul className="divide-y divide-dark/10">
            {drivers.map((driver) => (
              <li
                key={driver.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-heading text-xl font-semibold text-dark">{driver.name}</p>
                    <button
                      type="button"
                      onClick={() => void handleToggleActive(driver)}
                      className={`rounded-full px-2.5 py-0.5 font-body text-[0.65rem] font-semibold uppercase tracking-wider ${
                        driver.is_active
                          ? 'bg-emerald-100 text-emerald-950 border border-emerald-300'
                          : 'bg-dark/10 text-dark/70 border border-dark/20'
                      }`}
                    >
                      {driver.is_active ? t.admin.drivers.active : t.admin.drivers.inactive}
                    </button>
                  </div>
                  <a
                    href={phoneTelHref(driver.phone)}
                    className="mt-1 inline-flex items-center gap-1.5 font-body text-xs text-dark/70 hover:text-amber-deep"
                  >
                    <PhoneCall size={13} />
                    <span>{driver.phone}</span>
                  </a>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => startEdit(driver)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[8px] border border-dark/20 bg-cream/60 px-3.5 font-body text-xs font-semibold text-dark hover:bg-pale-amber/50"
                  >
                    <Pencil size={15} />
                    <span>{t.admin.drivers.editDriver}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(driver)}
                    aria-label={t.admin.drivers.delete}
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[8px] border border-[#B3261E]/30 bg-[#B3261E]/10 text-[#B3261E] hover:bg-[#B3261E] hover:text-white transition"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={t.admin.drivers.deleteConfirmTitle}
        message={t.admin.drivers.deleteConfirmText}
        confirmLabel={t.admin.drivers.delete}
        cancelLabel={t.admin.dashboard.cancel}
        destructive
        busy={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  )
}
