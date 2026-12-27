/**
 * Switch — iOS-style on/off toggle.
 *
 * @example <Switch checked={debug} onChange={setDebug} label="Verbose logging" />
 */
import { cn } from '../../lib/cn'

export interface SwitchProps {
  checked: boolean
  onChange: (next: boolean) => void
  /** Accessible label. */
  label: string
  disabled?: boolean
}

export function Switch({ checked, onChange, label, disabled }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-[20px] w-[34px] shrink-0 items-center rounded-full transition-colors duration-200',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-45',
        checked ? 'bg-primary' : 'bg-fg/15'
      )}
    >
      <span className={cn('inline-block h-[16px] w-[16px] rounded-full bg-white shadow-[0_1px_3px_0_rgb(0_0_0/0.1),0_1px_2px_-1px_rgb(0_0_0/0.1)] transition-transform duration-200', checked ? 'translate-x-[16px]' : 'translate-x-[2px]')} />
    </button>
  )
}
