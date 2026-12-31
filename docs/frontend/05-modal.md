# 5. Build the Modal

One modal adds and edits a record. It collects the values and hands them to
whoever opened it, which does the saving.

## What It Owns

- The form's starting values
- Its fields and the options in them
- Logic between fields, such as clearing the category when the program changes

It leaves the save to the caller and the field rules to the backend contract. The
shared `Modal` handles the Save button, progress, failed saves, focus, and closing.

## Set Up

1. Create the modal:

   ```bash
   npm run scaffold:frontend -- modal frontend/src/pages/Admin/Budgets/components BudgetModal
   ```

2. Write the form hook, `hooks/use<Domain>Modal.ts`. It calls `useForm` with
   `zodResolver` and the contract's body, and returns what the fields need.
3. Write two components in the modal file, as in
   [TaskModal.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskModal/TaskModal.tsx):
   - `<Domain>Modal` renders the shared `Modal` with a title, the form, and `onSave`.
   - `<Domain>Form`, below it, calls the hook as `const form = use<Domain>Modal(props.data)`
     and renders the fields.
4. Pass each dropdown the record's current choice as `savedOption`, so it stays in
   the list even when the user can no longer pick it.
5. Open it with `useOpenModal()`. Never render it directly.

## Lifecycle

Most forms need only the first two steps.

1. **Open.** A new record starts from defaults and anything the caller passes, such
   as the clicked date. An edit starts from the saved record.
2. **Save.** The form checks the values against the contract and passes the full
   record to `onSave`.
3. **Form logic.** Changing one field updates another that depends on it.
4. **Options.** Dropdowns load their choices. A field whose choices fail to load
   says so and is disabled.

## Test

The contract's tests cover the field rules, so don't repeat them here.

| Step | Test file | Check |
|---|---|---|
| Open | Form hook | Defaults the form works out itself, such as today's date |
| Save | Form hook | One save of an edited record that checks every field |
| Form logic | Form hook | Each rule between fields |
| Options | Modal | Only what needs the screen, such as failed choices or choosing a file |

A modal with nothing in the last row needs only the hook test.

**Examples:** [useTaskModal.test.ts](../../frontend/src/pages/Staff/Tasks/components/TaskModal/hooks/useTaskModal.test.ts)
and [TaskModal.test.tsx](../../frontend/src/pages/Staff/Tasks/components/TaskModal/TaskModal.test.tsx)
