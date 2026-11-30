# Ownership

## Choose the Narrowest Owner

Choose by responsibility, dependency direction, and lifecycle; file length does not determine ownership.

| Owner | Responsibility |
|---|---|
| `pages/<RouteFamily>/<Page>/` | Route-specific composition, APIs, hooks, types, and behavior |
| `pages/<RouteFamily>/common/` | Behavior shared by sibling routes in one family |
| `common/features/<domain>/` | Business-aware capability used by multiple route families |
| `common/components/` | Domain-agnostic UI and interaction primitives |
| `common/hooks/` and `common/utils/` | Small generic hooks and pure utilities |
| `app`, `auth`, `http`, `query` | Root composition and technical infrastructure |

- Keep implementation, tests, and supporting files with their feature or component.
- Promote a contract only when its ownership becomes shared. A second consumer or similar values alone do not justify promotion.

## Preserve Import Direction

- Follow `pages → common/features → common/components`, with root infrastructure below these layers.
- Never import a page from common code.
- Pages may import another page's route-owned code when that page remains the clearest owner.
- Import contracts from their owner without circular dependencies or runtime dependencies back to parent components.

## Place Hooks

1. Place a component-private hook and its tests in that component's `hooks/` directory.
2. Lift it to the nearest common owner only when it coordinates children, shares resources, or must survive a child's unmount.
3. Pass parent-coordinated behavior through props.

The page owns `hooks/data/use<Domain>ReferenceData` for shared reference
lookups. Table, calendar, and dashboard query hooks stay with their consuming
components. `components/<Domain>Table/hooks/use<Domain>Table.tsx` also lives
with the table component even when the route calls it to share column
definitions with `PageContainer` and `<Domain>Table`. Follow the
[page data flow contract](02-state-and-data.md#page-data-flow) for the target
structure and downward data flow.

Do not collect descendant hooks at a parent merely because it renders those descendants.

## Place Types and Utilities

- **Utilities:** Pure transforms, constants, date arithmetic, and library adapters.
- **Naming:** Use the plural `<Page>` name for the route directory, route component, and page-shared API file (`Tasks/Tasks.tsx`, `api/tasks.api.ts`); use the singular `<Domain>` prefix for contracts, components, and hooks (`TaskFilters`, `TaskTable`, `useTaskActions`, `useTaskReferenceData`).
- **API adapters:** Place every `*.api.ts` (and `.api.test.ts`) inside a colocated `api/` directory: page-shared endpoints and filter serializers in `api/<page>.api.ts`, view-/modal-/card-exclusive endpoints in `components/<Owner>/api/<owner>.api.ts`, and shared feature endpoints in `common/features/<Feature>/api/<feature>.api.ts`. Keep browser DOM helpers (such as file downloads) in `utils/`, not API files. Extract shared response item shapes (e.g., `HoursBreakdownItem`) into `types.ts` when shared across adapters and cards.
- **Local types:** Keep component-, hook-, and page-only types beside their owner.
- **One canonical contract per page hook** (no parallel `*Result` duplicates):
  - `<Domain>Actions` in `types.ts` (returned by `use<Domain>Actions`).
  - `<Domain>References`, `<Domain>Preferences`, and `<Domain>Selection` beside their hooks.
  - `Saved<Domain>Preferences` for persisted DB JSON when its shape differs from live controls.
- **Downstream narrowing:** Pass `controls`, `selection`, and `actions` directly and narrow with `Pick` on consumer props/options instead of re-declaring fields.
- **Stable hook deps:** Destructure picked callbacks for `useMemo`/`useCallback` dependency arrays so unrelated state updates do not recompute views.

See [Page Data Flow](02-state-and-data.md#page-data-flow) for examples.

Follow [TypeScript Contracts](../coding-standards/typescript-contracts.md)
for explicit boundary inputs and returns, named object contracts, and local inference.

## Rendered Components

Keep the component's `.tsx` file and rendering tests at the root of its owner directory.

1. Extract a region when it has a clear name and independent contract.
2. Keep simple local state and presentation handlers in the component.
3. Use a focused hook for stateful policy, effects, subscriptions, or async coordination.
4. Place private helpers below the component in caller order.

Do not create hooks merely to rename state or forward props.

## Own Interaction Lifecycles

- Keep each interaction's guards, transitions, completion, cancellation, and cleanup together.
- Separate unrelated lifecycles.
- Coordinate global registrations at the narrowest shared owner; keep instance resources with their instance.
- Pair listeners, observers, timers, subscriptions, and external instances with cleanup on completion, cancellation, dependency changes, and unmount.

### Modal and Form Lifetimes

- Mount each modal interaction's content on open and unmount it on close or
  successful completion. This includes forms, viewers, reports, details, and confirmations.
- **Open target & confirmation:** Own in `use<Domain>Actions` (or interaction owner) so routes stay layout composition.
- **Mounted draft:** Keep form draft, validation, and submission feedback inside the mounted modal instance; disable inputs and actions while `submitStatus` is `submitting` or `success`.
- **Save handoff:** Form modals validate the draft and call a single `await onSave(input)` callback. The opening owner (`use<Domain>Actions` for page modals, or a dashboard/parent workflow hook for sub-resource modals) owns write API calls and cache/view synchronization.
- **Remote option lookups:** Import option-lookup APIs directly in the modal hook; do not thread loader props through the page or modal.
- Use React Hook Form for modal form values and submission. Register native
  inputs, and connect custom controls with `Controller` or `setValue` when
  their changes also coordinate related fields.
- Derive `submitStatus` with `getFormSubmitStatus` from `formState.isSubmitting`,
  `formState.isSubmitSuccessful`, and the `root.submission` error message.
  Set that error for form-wide validation or save failures. Pass any custom
  `statusMessages` to `Modal`, which selects the message for the current status.
- Keep an explicit `isOpen` interface when the modal uses one. A thin modal owner
  can conditionally mount its state-owning content without another visibility state.
- Initialize once from supplied edit data or add defaults. Pass records already
  loaded by the opening view; do not fetch them again to initialize the draft.
- Name incoming records and context by their domain meaning, such as `task`,
  `programId`, and `date`, without `initial` or `supplied` prefixes. Keep editable
  values together under `draft`, using the same field names (`draft.programId`,
  `draft.date`). A form library may own the draft instead. Reserve `selected`
  names for selection outside the form draft.
- Order draft field declarations and initialization to match the form's DOM
  order, including fields within conditional sections. Keep non-rendered
  identifiers and interaction metadata separate from that field sequence.
- Close or successful completion clears the target and unmounts the interaction.
  Preserve the shared dialog's success feedback until its close callback runs.
- Reopening starts a fresh instance. Key the form by target identity if the target
  can change without closing. Background record refreshes do not replace drafts.
- Do not clear drafts on close or simulate mounting with reset effects or draft refs.
  Keep option loading and resource cleanup separate from draft initialization.
- Preview URLs, zoom controls, and modal-owned requests follow the same lifetime;
  unmounting releases resources and cancels unfinished loads.
- A related child dialog can suspend its parent while keeping that parent mounted.
  Closing the parent interaction discards both forms.
- Inline and route forms follow their interaction's lifetime: completion or
  navigation unmounts the editor; starting another entry mounts a fresh instance.

## Add Sidebar Navigation

The application shell owns sidebar destinations:

1. Connect the protected route in `app/App.tsx`.
2. Define permission-derived visibility in `useAppNavigation`.
3. Add the label and URL in `AppNavigation`.

Redirect aliases and public authentication routes do not need sidebar entries.

## Enforcement

See [Review](../../.agents/skills/02-review-changes/SKILL.md) for assessment and evidence.
