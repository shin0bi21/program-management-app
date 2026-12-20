import type { ReactNode } from 'react';
import './FormDescription.css';

interface FormDescriptionProps {
  children: ReactNode;
  id?: string;
}

/** Displays supporting text that a control or dialog can reference with aria-describedby. */
export default function FormDescription({ children, id }: FormDescriptionProps) {
  return <p id={id} className="form-description">{children}</p>;
}
