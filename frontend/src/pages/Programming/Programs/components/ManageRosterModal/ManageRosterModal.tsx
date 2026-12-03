import { useMemo, type ReactElement } from 'react';
import type { ProgramRosterYouth, RosterMutationResult } from '../../api/programCycleAssignments.api';
import Button from '../../../../../common/components/Button/Button';
import Modal from '../../../../../common/components/Modal/Modal';
import SearchInput from '../../../../../common/components/SearchInput/SearchInput';
import type { ProgramCycleAssignment } from '../../types';
import { useProgramRoster } from './hooks/useProgramRoster';
import { useManageRosterModal } from './hooks/useManageRosterModal';
import './ManageRosterModal.css';

interface ManageRosterModalProps {
  assignment: ProgramCycleAssignment;
  onClose: () => void;
  onSuccess: (result: RosterMutationResult) => void | Promise<void>;
}

interface RosterFormProps extends ManageRosterModalProps {
  youth: ProgramRosterYouth[];
  appliedSearch: string;
  setAppliedSearch: (value: string) => void;
  filterYouth: (profiles: ProgramRosterYouth[]) => ProgramRosterYouth[];
  error: string | null;
  refresh: () => Promise<void>;
}

/**
 * Loads eligible youth for the selected assignment before mounting its roster draft.
 * Callers mount this modal only while open (e.g. `{roster && <ManageRosterModal key={rosterKey} ... />}`).
 * @param props - Selected assignment and roster completion actions.
 * @example <ManageRosterModal assignment={assignment} onClose={close} onSuccess={sync} />
 */
export default function ManageRosterModal({ assignment, onClose, onSuccess }: ManageRosterModalProps): ReactElement {
  const roster = useProgramRoster(assignment);
  if (!roster.ready) {
    return <Modal isOpen onClose={onClose} title={`${assignment.program} - ${assignment.cycle} Roster`}>
      {roster.error
        ? <p role="alert">{roster.error} <Button onClick={() => { void roster.refresh().catch(() => undefined); }}>Retry</Button></p>
        : <p className="page-empty">Loading youth…</p>}
    </Modal>;
  }

  return (
    <RosterForm
      assignment={assignment}
      onClose={onClose}
      onSuccess={onSuccess}
      youth={roster.youth}
      appliedSearch={roster.appliedSearch}
      setAppliedSearch={roster.setAppliedSearch}
      filterYouth={roster.filterYouth}
      error={roster.error}
      refresh={roster.refresh}
    />
  );
}

/** Edits a mounted roster selection and submits it through the modal's Save action. @example <RosterForm {...props} /> */
function RosterForm({
  assignment,
  onClose,
  onSuccess,
  youth,
  appliedSearch,
  setAppliedSearch,
  filterYouth,
  error,
  refresh,
}: RosterFormProps): ReactElement {
  const visibleYouth = useMemo(() => filterYouth(youth), [filterYouth, youth]);
  const workflow = useManageRosterModal({ assignment, youth, refresh, onSuccess });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${assignment.program} - ${assignment.cycle} Roster`}
      formId="manage-roster-form"
      status={workflow.submitStatus}
      statusMessages={workflow.statusMessages}
    >
      <form id="manage-roster-form" onSubmit={workflow.submit} aria-busy={workflow.isFormLocked}>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="manage-roster-controls">
          <SearchInput
            className="manage-roster-search"
            label="Search youth"
            disabled={workflow.isFormLocked}
            appliedValue={appliedSearch}
            onApply={setAppliedSearch}
            placeholder="Search by name or school"
          />
          <fieldset className="manage-roster-age-filter" aria-describedby="roster-age-help">
            <legend>Min/max age</legend>
            <div className="manage-roster-age-filter__fields">
              <label htmlFor="roster-minimum-age">
                Minimum age
                <input
                  id="roster-minimum-age"
                  type="number"
                  value={assignment.minAge ?? ''}
                  placeholder="Any"
                  readOnly
                  disabled
                />
              </label>
              <label htmlFor="roster-maximum-age">
                Maximum age
                <input
                  id="roster-maximum-age"
                  type="number"
                  value={assignment.maxAge ?? ''}
                  placeholder="Any"
                  readOnly
                  disabled
                />
              </label>
            </div>
            <p id="roster-age-help" className="manage-roster-age-filter__help">
              Age limits are set on the program.
            </p>
          </fieldset>
        </div>
        <div className="manage-roster-list" aria-label="Program cycle roster">
          {visibleYouth.map(profile => (
            <label key={profile.id} className="manage-roster-list__item">
              <input
                type="checkbox"
                checked={workflow.selectedYouthIds.includes(profile.id)}
                disabled={workflow.isFormLocked}
                onChange={() => workflow.toggleYouth(profile.id)}
              />
              <span>
                <strong>{profile.firstName} {profile.lastName}</strong>
                <small>
                  Age {profile.age ?? '—'}
                  {profile.schoolName ? ` · ${profile.schoolName}` : ''}
                </small>
              </span>
            </label>
          ))}
          {visibleYouth.length === 0 && !error && (
            <p className="page-empty">{youth.length ? 'No youth match your search.' : 'No eligible youth found.'}</p>
          )}
        </div>
      </form>
    </Modal>
  );
}
