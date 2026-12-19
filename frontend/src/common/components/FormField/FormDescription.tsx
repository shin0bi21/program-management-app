import type { ReactNode } from 'react';

/** Displays supporting text within a form using the shared form typography. */
export default function FormDescription({ children }: { children: ReactNode }) {
  return <p className="form-description">{children}</p>;
}
