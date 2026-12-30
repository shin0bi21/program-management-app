import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { getErrorMessage } from '../../../http/errors';
import { apiUrl } from '../../../http/transport';
import PageContainer from '../../../common/components/PageContainer/PageContainer';
import MessageOverlay from '../../../common/components/MessageOverlay/MessageOverlay';
import useAccountData from './hooks/data/useAccountData';
import { deleteAccountPhoto, getAccountPhoto, uploadAccountPhoto } from './api/accountPhoto.api';
import useAccountReferences from '../../Admin/Users/hooks/data/useAccountReferences';
import './Account.css';

/**
 * Displays the current account identity, profile photo controls, and assigned programs.
 * @example <Account />
 */
export default function Account() {
  // Page data.
  const { name, email, role, programData } = useAccountData();
  const accountReferences = useAccountReferences();
  const roleDisplay = accountReferences.data?.roles.find(option => option.id === role)?.name
    ?? (accountReferences.isLoading ? 'Loading…' : role);
  const programNames = (programData.data ?? []).map(program => program.title).join(', ');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getAccountPhoto()
      .then(result => {
        if (active) setPhotoUrl(result.photoUrl);
      })
      .catch(error => {
        if (active) setPhotoError(getErrorMessage(error, 'Could not load profile photo'));
      });
    return () => {
      active = false;
    };
  }, []);

  /** Uploads a newly chosen image file as the signed-in user's profile photo. */
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setPhotoBusy(true);
    setPhotoError(null);
    try {
      const result = await uploadAccountPhoto(file);
      setPhotoUrl(result.photoUrl);
    } catch (error) {
      setPhotoError(getErrorMessage(error, 'Could not update profile photo'));
    } finally {
      setPhotoBusy(false);
    }
  }

  /** Removes the signed-in user's current profile photo. */
  async function handleRemovePhoto() {
    setPhotoBusy(true);
    setPhotoError(null);
    try {
      await deleteAccountPhoto();
      setPhotoUrl(null);
    } catch (error) {
      setPhotoError(getErrorMessage(error, 'Could not remove profile photo'));
    } finally {
      setPhotoBusy(false);
    }
  }

  // Page messages.
  const programError = programData.error ? {
    message: getErrorMessage(programData.error, 'Could not load programs'),
    action: { label: 'Retry', onClick: () => { void programData.refetch(); } },
  } : null;

  return <PageContainer title="My Account" ariaLabel="My Account">
    <MessageOverlay messages={[programError, photoError]} />
    <div className="account-card">
      <div className="account-field account-photo-row">
        <span className="account-label">Photo</span>
        <div className="account-photo-controls">
          {photoUrl ? (
            <img
              src={apiUrl(photoUrl)}
              alt={name ? `${name} profile photo` : 'Profile photo'}
              className="account-photo-preview"
            />
          ) : (
            <div className="account-photo-fallback" aria-hidden="true">
              {initialsFor(name)}
            </div>
          )}
          <div className="account-photo-actions">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="account-photo-button"
              disabled={photoBusy}
              onClick={() => fileInputRef.current?.click()}
            >
              {photoUrl ? 'Change Photo' : 'Upload Photo'}
            </button>
            {photoUrl && (
              <button
                type="button"
                className="account-photo-button account-photo-remove"
                disabled={photoBusy}
                onClick={() => { void handleRemovePhoto(); }}
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      <div className="account-field">
        <span className="account-label">Name</span>
        <span className="account-value">{name}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Email</span>
        <span className="account-value">{email}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Role</span>
        <span className="account-value account-role">{roleDisplay}</span>
      </div>
      <div className="account-field">
        <span className="account-label">Programs</span>
        <span className="account-value">
          {programData.isLoading ? 'Loading…' : programNames || '—'}
        </span>
      </div>
    </div>
  </PageContainer>;
}

/** Returns up to two uppercase initials for a user without a profile photo. */
function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map(part => part[0].toUpperCase()).join('') || '?';
}
