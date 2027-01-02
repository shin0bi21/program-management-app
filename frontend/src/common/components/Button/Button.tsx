import { forwardRef, type ButtonHTMLAttributes, type PropsWithChildren } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'ghost-danger';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  fullWidth?: boolean;
  /** Makes the button square, for an icon with no text. */
  icon?: boolean;
}

/**
 * Renders a styled native button at the app's one button size and forwards its ref and native attributes.
 * Defaults to type="button"; form submission requires type="submit".
 * @param props - Content, visual variant, icon shape, optional full width, and native button attributes.
 * @param ref - Receives the underlying button for focus or other DOM access.
 * @example <Button type="submit" variant="primary" disabled={pending}>Save</Button>
 */
const Button = forwardRef<HTMLButtonElement, PropsWithChildren<ButtonProps>>(function Button(
  {
    children,
    className = '',
    variant = 'primary',
    fullWidth = false,
    icon = false,
    type = 'button',
    ...props
  },
  ref,
) {
  const classes = ['btn', variant !== 'primary' && variant, icon && 'icon', fullWidth && 'full-width', className]
    .filter(Boolean).join(' ');

  return (
    <button ref={ref} type={type} className={classes} {...props}>
      {children}
    </button>
  );
});

export default Button;
