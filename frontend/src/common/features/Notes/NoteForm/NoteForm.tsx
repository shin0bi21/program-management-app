import type { FormEvent, ReactNode, RefCallback } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

import FloatingSelect from '../../../components/FloatingSelect/FloatingSelect';
import type { FloatingSelectOption } from '../../../components/FloatingSelect/types';
import FormField from '../../../components/FormField/FormField';

interface NoteFormProps {
  formId: string;
  formRef?: RefCallback<HTMLFormElement>;
  categoryLabel: string;
  category: string;
  categoryOptions: Array<{ id: string; name: string }>;
  savedCategory: FloatingSelectOption | undefined;
  detailsField: UseFormRegisterReturn<'details'>;
  errors?: { category?: { message?: string }; details?: { message?: string } };
  maxLength?: number;
  children?: ReactNode;
  onCategoryChange?: (category: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void | Promise<void>;
}

/**
 * Displays the shared category and note fields for a caller-owned draft.
 * @param props.savedCategory - The edited note's saved category; undefined for a new note.
 * @param props.onCategoryChange - Updates the selected category. Omit it for a fixed category.
 * @example <NoteForm {...fields} onSubmit={submit} />
 */
export default function NoteForm({
  formId,
  formRef,
  categoryLabel,
  category,
  categoryOptions,
  savedCategory,
  detailsField,
  errors,
  maxLength = 5000,
  children,
  onCategoryChange,
  onSubmit,
}: NoteFormProps) {
  return <form id={formId} ref={formRef} onSubmit={onSubmit}>
    <FormField id={`${formId}-category`} label={categoryLabel} error={errors?.category?.message}>
      <FloatingSelect
        id={`${formId}-category`}
        ariaLabel={categoryLabel}
        value={category}
        options={categoryOptions.map(({ id, name }) => ({ id, label: name }))}
        savedOption={savedCategory}
        onChange={onCategoryChange}
      />
    </FormField>
    <FormField id={`${formId}-details`} label="Note *" error={errors?.details?.message}>
      <textarea
        id={`${formId}-details`}
        rows={5}
        maxLength={maxLength}
        required
        {...detailsField}
      />
    </FormField>
    {children}
  </form>;
}
