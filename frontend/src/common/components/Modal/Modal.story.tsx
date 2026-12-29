import { useState } from 'react';

import FloatingSelect from '../FloatingSelect/FloatingSelect';
import Modal, { type ModalContentProps } from './Modal';
import useOpenModal from './hooks/useOpenModal';

export function Interactive() {
  const openModal = useOpenModal();
  return <main style={{ minHeight: '150vh', padding: 24 }}>
    <button type="button" onClick={() => openModal(ProfileEditor, { title: 'Edit profile', onSave: saveProfile })}>Open profile</button>
  </main>;
}

export function Submitting() {
  const openModal = useOpenModal();
  return <button type="button" onClick={() => openModal(ProfileEditor, {
    title: 'Active submission',
    onSave: () => new Promise<void>(() => {}),
  })}>Open active submission</button>;
}

export function Success() {
  const openModal = useOpenModal();
  return <button type="button" onClick={() => openModal(ProfileEditor, {
    title: 'Completed submission',
    onSave: saveProfile,
  })}>Open completed submission</button>;
}

/** Opens an editor with a dropdown to exercise the nested Escape interaction. */
export function DropdownEditor() {
  const openModal = useOpenModal();
  return <button type="button" onClick={() => openModal(DropdownModal, {})}>Open editor</button>;
}

function ProfileEditor({ title, onSave }: { title: string; onSave: (name: string) => Promise<void> }) {
  return <Modal data={undefined} title={title} content={ProfileForm} onSave={onSave} />;
}

function ProfileForm({ formId, formRef, onSave }: ModalContentProps<undefined, string>) {
  return <form id={formId} ref={formRef} onSubmit={event => {
    event.preventDefault();
    onSave(String(new FormData(event.currentTarget).get('name')));
  }}>
    <label htmlFor="profile-name">Name</label>
    <input id="profile-name" name="name" defaultValue="Ada" />
  </form>;
}

function saveProfile() {
  return Promise.resolve();
}

function DropdownModal() {
  return <Modal data={undefined} title="Editor" content={DropdownContent} />;
}

function DropdownContent() {
  const [value, setValue] = useState('one');
  return <>
    <label htmlFor="editor-name">Name</label>
    <input id="editor-name" defaultValue="unfinished" />
    <FloatingSelect id="editor-choice" ariaLabel="Choice" value={value} onChange={setValue}
      options={[{ id: 'one', label: 'One' }]} savedOption={undefined} />
  </>;
}
