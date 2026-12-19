import Button from '../../Button/Button';

export default function ModalFooter({ formId, disabled, label, variant }: {
  formId: string;
  disabled: boolean;
  label: string;
  variant: 'primary' | 'danger';
}) {
  return <fieldset className="modal-footer" disabled={disabled}>
    <Button type="submit" form={formId} variant={variant}>{label}</Button>
  </fieldset>;
}
