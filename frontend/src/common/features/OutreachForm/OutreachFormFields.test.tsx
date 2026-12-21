// Scope: verifies outreach field constraints and accessible controlled-select errors.
import { useEffect } from 'react';
import { render, screen } from '@testing-library/react';
import { useForm } from 'react-hook-form';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { z } from 'zod';
import type { leadDataSchema } from '../../../../../backend/src/features/outreach/leads/common/contracts/lead.schemas';
import OutreachFormFields from './OutreachFormFields';

describe('OutreachFormFields', () => {
  afterEach(() => vi.useRealTimers());

  it('requires a past birthdate without a minimum age in browser validation', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 28, 12));
    render(<TestForm />);

    const input = screen.getByLabelText('Date of Birth *');
    expect(input).toHaveAttribute('type', 'date');
    expect(input).toBeRequired();
    expect(input).not.toHaveAttribute('min');
    expect(input).toHaveAttribute('max', '2026-10-27');
  });

  it('shows the relationship validation message on the relationship field', async () => {
    render(<TestForm showRelationshipError />);

    expect(await screen.findByRole('combobox', {
      name: 'Relationship',
      description: 'Relationship is required',
    })).toBeInTheDocument();
  });
});

/**
 * Displays intake controls with an optional relationship error for accessibility examples.
 * @param props - Whether to supply the controlled field's validation message.
 * @example <TestForm showRelationshipError /> // associates the message with its trigger
 */
function TestForm({ showRelationshipError = false }: { showRelationshipError?: boolean }) {
  const { control, formState: { errors }, register, setError } = useForm<z.input<typeof leadDataSchema>>();

  useEffect(() => {
    if (showRelationshipError) {
      setError('contactRelationship', { message: 'Relationship is required' });
    }
  }, [setError, showRelationshipError]);

  return (
    <form>
      <OutreachFormFields
        idPrefix="outreach"
        register={register}
        control={control}
        errors={errors}
      />
    </form>
  );
}
