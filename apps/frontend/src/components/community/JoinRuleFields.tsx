import { useId } from 'react'
import { CAP_ERROR, isSupportedCap, MAX_MEMBER_CAP, type JoinRule } from '@/lib/admission'

interface Props {
  value: JoinRule
  onChange: (change: Partial<JoinRule>) => void
  disabled?: boolean
  /** The cap the community has now: one from before caps ran from 1 to 150 is shown as it is until someone changes it. */
  savedCap?: number | null
  capError?: string
}

const CHOICES = [
  { approval: false, label: 'Open', description: 'Anyone can join right away.' },
  { approval: true, label: 'Approval required', description: 'People ask to join, and an admin or moderator approves them.' },
]

/** The one join question and the member cap, the same when a community is created and in its settings (Sprint 163). */
export default function JoinRuleFields({ value, onChange, disabled = false, savedCap, capError }: Props) {
  const id = useId()
  const error = capError ?? (isSupportedCap(value.member_cap) || value.member_cap === savedCap ? undefined : CAP_ERROR)
  return (
    <div className="space-y-4">
      <fieldset disabled={disabled}>
        <legend className="block text-sm font-medium text-text-muted mb-2">Can people join right away, or ask to join?</legend>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {CHOICES.map(({ approval, label, description }) => (
            <label
              key={label}
              className={`flex items-start p-3 border rounded cursor-pointer ${
                value.join_approval_required === approval ? 'border-primary bg-primary-light' : 'border-border hover:border-primary'}`}
            >
              <input
                type="radio"
                name={`${id}-join`}
                aria-label={label}
                aria-describedby={`${id}-${approval}`}
                checked={value.join_approval_required === approval}
                onChange={() => onChange({ join_approval_required: approval })}
                className="mt-0.5 mr-2"
              />
              <span>
                <span className="block font-medium text-sm text-text">{label}</span>
                <span id={`${id}-${approval}`} className="block text-xs text-text-muted mt-0.5">{description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${id}-cap`} className="block text-sm font-medium text-text-muted mb-2">Maximum members</label>
        <input
          id={`${id}-cap`}
          type="number"
          min={1}
          max={MAX_MEMBER_CAP}
          disabled={disabled}
          value={value.member_cap ?? ''}
          onChange={(e) => onChange({ member_cap: e.target.value === '' ? null : Number(e.target.value) })}
          aria-invalid={!!error}
          aria-describedby={`${id}-cap-help`}
          className="w-full px-4 py-2 border border-border rounded focus:ring-2 focus:ring-primary focus:border-transparent disabled:bg-border-light"
        />
        <p id={`${id}-cap-help`} className={`mt-1 text-xs ${error ? 'text-red-500' : 'text-text-subtle'}`}>
          {error ?? (isSupportedCap(value.member_cap)
            ? `From 1 to ${MAX_MEMBER_CAP}. Nobody is removed when it is below the number of members; new people wait for room.`
            : `This community's limit is from before limits ran from 1 to ${MAX_MEMBER_CAP}. It stays until you change it.`)}
        </p>
      </div>
    </div>
  )
}
