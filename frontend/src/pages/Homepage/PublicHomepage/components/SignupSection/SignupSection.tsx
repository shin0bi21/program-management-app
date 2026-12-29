import { useEffect, useState } from 'react';
import { Controller } from 'react-hook-form';
import Button from '../../../../../common/components/Button/Button';
import OutreachFormFields from '../../../../../common/features/OutreachForm/OutreachFormFields';
import FloatingSelect from '../../../../../common/components/FloatingSelect/FloatingSelect';
import FormField from '../../../../../common/components/FormField/FormField';
import { getErrorMessage } from '../../../../../http/errors';
import { useSignupSection } from './hooks/useSignupSection';
import './SignupSection.css';

/**
 * Displays signup and replaces each accepted form with feedback for 2500 milliseconds.
 * Starting another entry mounts a fresh form after that feedback ends.
 * @example <SignupSection />
 */
export default function SignupSection() {
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (!showSuccess) return;

    const timeoutId = window.setTimeout(() => setShowSuccess(false), 2500);
    return () => window.clearTimeout(timeoutId);
  }, [showSuccess]);

  return (
    <section id="signup" className="cohort-section" aria-labelledby="cohort-section-title">
      <div className="section-inner">
        <div className="cohort-section-copy">
          <h2 id="cohort-section-title" className="section-title">Interested?</h2>
          <p className="cohort-section-description">
            Leave your contact information below and we will follow up with next steps.
          </p>
        </div>
        <div className="cohort-form-shell">
          {showSuccess ? (
            <div className="cohort-success-card" role="status">
              <p className="cohort-success-title">Thank you for your submission.</p>
              <p className="cohort-success-copy">We will be in touch with next steps soon.</p>
            </div>
          ) : <SignupForm onSuccess={() => setShowSuccess(true)} />}
        </div>
      </div>
    </section>
  );
}

interface SignupFormProps {
  onSuccess: () => void;
}

/**
 * Owns one blank intake draft until the server accepts it or the section unmounts.
 * @param props.onSuccess - Ends this form instance and shows the section's feedback.
 * @example <SignupForm onSuccess={showFeedback} />
 */
function SignupForm({ onSuccess }: SignupFormProps) {
  const form = useSignupSection(onSuccess);
  const isFormLocked = form.save.isPending;

  return (
    <form className="cohort-inline-form" onSubmit={form.submit}>
      <fieldset className="cohort-inline-form-fields" disabled={isFormLocked}>
        {!isFormLocked && form.save.error && (
          <div className="form-error" role="alert">{getErrorMessage(form.save.error, 'Unable to submit the form right now.')}</div>
        )}
        <input type="text" hidden tabIndex={-1} autoComplete="off" aria-hidden="true" {...form.register('website')} />
        <div className="outreach-form-section">
          <Controller
            name="submittedByRole"
            control={form.control}
            render={({ field }) => (
              <FormField id="cohort-submittedByRole" label="Who is filling out this form? *" error={form.errors.submittedByRole?.message}>
                <FloatingSelect
                  id="cohort-submittedByRole"
                  ariaLabel="Who is filling out this form?"
                  value={field.value ?? ''}
                  options={[
                    { id: 'youth', label: 'Youth' },
                    { id: 'parent', label: 'Parent' },
                    { id: 'guardian', label: 'Guardian' },
                  ]}
                  savedOption={undefined}
                  onChange={field.onChange}
                  disabled={isFormLocked}
                />
              </FormField>
            )}
          />
        </div>
        <OutreachFormFields idPrefix="cohort" register={form.register} control={form.control} errors={form.errors} disabled={isFormLocked} />
        <div className="cohort-inline-form-actions">
          <Button type="submit" disabled={isFormLocked}>
            {isFormLocked ? 'Submitting...' : 'Submit'}
          </Button>
        </div>
      </fieldset>
    </form>
  );
}
