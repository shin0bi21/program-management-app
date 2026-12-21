# TypeScript Contracts

Define boundary types in source so callers can understand inputs and results.
Document constraints and behavior that types cannot express using
[Code Documentation](documentation.md).

## Type Declarations

- Explicitly type function inputs. Allow contextual inference for callbacks when
  a typed caller establishes their parameter types, such as array methods,
  query callbacks, and component event handlers.
- Infer returns. Components, hooks, and helpers infer their returns while still
  typing their inputs. Annotate a return only at the network boundary or where
  inference falls short:
  - API adapters declare the actual async contract, such as `Promise<Task>`.
  - Annotate when the inferred type would be wrong: a literal union that widens
    to `string` once returned in an object, a recursive function, `unknown` over
    parsed JSON, or an object literal whose callbacks or literal IDs need the
    declared type.
  - Table column hooks type the column array inside the hook, such as
    `useMemo<TableColumnDef<Domain>[]>`, and infer the hook's return.
  - Backend and script modules may also annotate exported utility returns.
- Name data types, not behavior. Domain records, API inputs and results, and
  reference data get named types; hook results, action sets, and callbacks do
  not. A view derives what it receives from the hook that produces it, where it
  is used: `ReturnType<typeof useTablePreferences<TaskSortKey>>` when it takes
  the whole result, or `Pick<ReturnType<typeof useHoursActions>, 'add' | 'edit'>`
  when it reads part of a larger result. Do not export a named alias for a hook
  result, such as `type HoursActions = ReturnType<typeof useHoursActions>`.
  Shared components own their props, because many producers feed them.
- When a component only forwards a prop to its own child or hook, take the type
  from that owner, such as `ComponentProps<typeof TaskActionsMenu>['actions']`,
  instead of restating it. A component whose props supply all of its own hook's
  options extends them (`interface TaskModalProps extends UseTaskModalOptions`)
  instead of declaring them again; a single shared option may stay declared in
  both. A hook that wraps a component takes the component's props with
  `ComponentProps<typeof ViewFileModal>`.
- Use named interfaces or type aliases for distinct object contracts at API,
  component, and hook boundaries. Reuse the canonical domain or library contract
  instead of repeating its structure. Derive subsets and endpoint shapes directly
  at method boundaries (`Partial<Domain>`, `Pick<Domain, ...>`, or an inline
  intersection like `AssignmentChanges & { program: Program }`) instead of
  introducing single-use wrapper aliases; reserve named `*Input` / `*Result`
  contracts for distinct shapes that need their own identity. Request bodies and
  shared domain values take their types from [shared contracts](#shared-contracts).
  Keep other types beside their owner; follow
  [frontend type ownership](../frontend/01-ownership.md#place-types-and-utilities).
- Reuse an existing field's type directly, for example `Hours['type']`.
- Derive a union from its runtime schema, for example
  `type HoursCategory = z.infer<typeof hoursCategorySchema>`, and read its values
  as `hoursCategorySchema.options`.
- Infer local variables when the initializer expresses the intended type.
  Annotate contract objects, nullable values, empty collections, or complex
  expressions when needed to clarify or constrain their types.
- Supply generic type arguments when inference cannot establish the intended
  contract. Avoid repeating a type already established by an annotation or
  typed initializer. A response generic describes expected JSON; it does not
  validate the response at runtime.

```ts
import type { SetTaskInput } from '../../../../../../backend/src/features/staff/tasks/common/contracts/task.schemas';

export function setTask(input: SetTaskInput, id?: Task['id']): Promise<Task> {
  const path = id ? `/tasks/${id}` : '/tasks';
  return id ? apiClient.put<Task>(path, input) : apiClient.post<Task>(path, input);
}
```

Here the input and return contracts are explicit, and the input comes from the
shared contract; the local `path` is inferred. The HTTP generic supplies a
response type that the URL cannot infer.

## Data Shapes and Boundaries

- Prioritize consistent domain shapes, field names, units, and formats across persistence, APIs, frontend state, and forms.
- Format values for display without introducing artificial domain data. For example, do not turn a date-only value into a timestamp just to format it.
- Convert representations only at boundaries that require it. Keep necessary conversions explicit and local to that boundary, with one canonical representation for the domain value.
- Raise concerns when an existing contract or dependency would require conflicting shapes or extra adapters. Propose the simpler contract instead of silently adding conversions, duplicate representations, or compatibility layers to keep implementation moving.
- Resolve issues within the authorized scope and flag broader decisions for discussion.

Follow [Dates and Times](date-and-time.md) for canonical date/time shapes and
the boundaries where timezone conversion is required.

## Shared Contracts

The backend owns request validation and response shapes. The frontend imports
the same schemas and inferred types. Keep `.schemas.ts` files in their owning
feature or capability's `contracts/` directory, such as
[`features/staff/hours/table/contracts/`](../../backend/src/features/staff/hours/table/contracts).
Put schemas and validators shared across features in
[`backend/src/common/contracts/`](../../backend/src/common/contracts).

- A schema file exports its route schemas (`params`, `querystring`, `body`,
  `response`), the enum schemas for its domain values, and their inferred types,
  such as `SetTaskInput`, `Task`, and `TaskStatus`. Display labels stay with the
  application that shows them.
- Every route that returns JSON declares `response` schemas by status code, such
  as `{ 200: taskSchema, 201: taskSchema }`; Fastify serializes through them,
  checking values and dropping undeclared keys. A response schema describes what
  the query returns: `z.string()` for IDs, dates, and timestamps, domain enums for
  domain values, and `.nullable()` where the column allows null. Cursor lists
  respond with `cursorPageSchema(rowSchema)`; their sort keys come only from the
  contract's `<domain>SortKeySchema`, which `local/cursor-sort-keys` enforces.
- Services type query rows with the contract record (`sql<Task[]>`), and frontend
  adapters, state, fixtures, and factories use the same type. Select only the
  columns the response sends; when a schema still drops or reshapes a field, a
  route test covers the serialized body.
- Backend routes pass the contract to Fastify, and services take its inferred
  types. Frontend API adapters take the same types, and forms validate with the
  contract body: `useForm({ resolver: zodResolver(setTaskSchema.body), defaultValues })`.
  When a default leaves a required choice unset and TypeScript takes the form type
  from the defaults, name the contract's inferred type instead of restating it:
  `useForm<SetYouthProfileNoteInput>({ ... })`.
- Neither application declares a request or response schema, or a type for API
  data. A form-only composition, such as a password confirmation, sits in the
  contract file beside the body it extends.
- Normalization such as trimming and blank-to-null belongs in the contract, so
  both sides save the same value. Keep each rule in step with the database check or
  column length it guards; a constraint failure reaches users as a server error,
  not a field message.
- Import contracts with relative paths. Contract source imports `zod` and other
  contracts (`vitest` in tests). ESLint (`local/import-direction`) enforces both
  that rule and limiting frontend imports from the backend to contract directories.
  The frontend resolves `zod` from its own dependencies.
- Test a contract rule once in `<name>.test.ts` beside it; the backend suite runs
  these tests.
