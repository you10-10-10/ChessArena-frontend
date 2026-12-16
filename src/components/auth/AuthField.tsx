'use client';

import type { InputHTMLAttributes } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Eye, EyeOff } from 'lucide-react';
import { useI18n } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

interface AuthFieldProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'type' | 'value' | 'onChange'
> {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  icon: LucideIcon;
  type?: 'text' | 'email' | 'password';
  hint?: string;
  passwordVisibility?: {
    visible: boolean;
    onToggle: () => void;
  };
}

export default function AuthField({
  id,
  label,
  value,
  onChange,
  icon: Icon,
  type = 'text',
  hint,
  passwordVisibility,
  ...inputProps
}: AuthFieldProps) {
  const { t } = useI18n();
  const inputType = type === 'password' && passwordVisibility?.visible ? 'text' : type;
  const hintId = hint ? `${id}-hint` : undefined;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-text-primary">
        {label}
      </label>
      <div className="relative">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted"
        />
        <input
          {...inputProps}
          id={id}
          type={inputType}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-describedby={hintId}
          className={cn(
            'arena-field py-3 ps-10',
            passwordVisibility ? 'pe-12' : 'pe-4',
          )}
        />
        {passwordVisibility && (
          <button
            type="button"
            aria-label={passwordVisibility.visible ? t('authHidePassword') : t('authShowPassword')}
            aria-pressed={passwordVisibility.visible}
            onClick={passwordVisibility.onToggle}
            className="absolute inset-y-0 end-1 grid w-11 place-items-center rounded-lg text-text-secondary transition-colors hover:text-text-primary"
          >
            {passwordVisibility.visible
              ? <EyeOff className="h-4 w-4" aria-hidden="true" />
              : <Eye className="h-4 w-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      {hint && (
        <p id={hintId} className="mt-1.5 text-xs leading-5 text-text-secondary">
          {hint}
        </p>
      )}
    </div>
  );
}
