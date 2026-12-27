import { AlertTriangle } from 'lucide-react'

interface ConfirmModalProps {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  cancelLabel: string
  destructive?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  destructive = false,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (!busy && e.target === e.currentTarget) onCancel()
      }}
      className="fixed inset-0 z-[210] flex items-center justify-center bg-dark/65 p-4 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative w-full max-w-md rounded-[8px] bg-cream p-6 shadow-lift ring-1 ring-dark/10">
        <div className="flex items-start gap-3">
          <span
            className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
              destructive ? 'bg-[#B3261E]/15 text-[#B3261E]' : 'bg-amber/20 text-amber-deep'
            }`}
          >
            <AlertTriangle size={20} strokeWidth={1.75} />
          </span>
          <div>
            <h3 id="confirm-modal-title" className="font-heading text-xl font-medium text-dark">
              {title}
            </h3>
            <p className="mt-2 font-body text-xs leading-relaxed text-dark/75">{message}</p>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-[44px] rounded-[8px] border border-dark/20 px-4 py-2 font-body text-xs font-semibold uppercase tracking-wider text-dark transition hover:bg-pale-amber/40 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-[44px] rounded-[8px] px-5 py-2 font-body text-xs font-semibold uppercase tracking-wider shadow transition disabled:opacity-50 ${
              destructive
                ? 'bg-[#B3261E] text-white hover:bg-[#B3261E]/90'
                : 'bg-amber text-dark hover:bg-amber/90'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
