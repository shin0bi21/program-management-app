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
- The `local/import-direction` rule in [ESLint](../../eslint.config.js) enforces these directions for common code, limits frontend→backend imports to contracts, keeps contract source limited to `zod` and other contracts, and prevents `pages/<family>/common/` from importing route-private code.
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

- **Utilities:** Pure transforms, constants, date arithmetic, and library adapters. Place a utility and its tests in the `utils/` directory of the only component that uses it, and lift it to the nearest common owner when several components do, as with [hooks](#place-hooks).
- **Naming:** Use the plural `<Page>` name for the route directory, route component, and page-shared API file (`Tasks/Tasks.tsx`, `api/tasks.api.ts`); use the singular `<Domain>` prefix for contracts, components, and hooks (`TaskFilters`, `TaskTable`, `useTaskActions`, `useTaskReferenceData`).
- **API adapters:** Follow [API Adapters](02-state-and-data.md#api-adapters) for placement. Request and response types come from the [shared contracts](../coding-standards/typescript-contracts.md#shared-contracts), never `types.ts`.
- **Local types:** Keep component-, hook-, and page-only types beside their owner.
- **Page hooks** infer their returns and export no result types. `Saved<Domain>Preferences` describes persisted DB JSON when its shape differs from the live preferences.
- **Downstream props:** Pass `references`, `preferences`, `selection`, and `actions` directly. Each view or hook derives the prop's type from the hook that produces it, following [TypeScript Contracts](../coding-standards/typescript-contracts.md#type-declarations).
- **Stable hook deps:** Destructure received callbacks for `useMemo`/`useCallback` dependency arrays so unrelated state updates do not recompute views.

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

## Place Styles

- Keep a component's stylesheet beside it (`<Component>.css`) and import it from that component. Classes used by one owner belong in that owner's stylesheet.
- Reserve `common/styles/` for shared design tokens, semantic text colors, and form primitives. `main.tsx` loads them once. Keep page container styles beside `PageContainer.tsx`.
- Scope short child classes to the component root, such as `.dashboard .header`. Add a state class to the element it describes, such as `.page-container.fill-viewport`.
- Scope overrides of shared classes under the owner's root class so they do not leak once the owner's chunk loads.
- Use `brand.css` tokens for colors, radii, spacing, and shadows instead of literal values, and reference only tokens that `brand.css` or a themed ancestor defines.
- Write one declaration per line with two-space indentation, one selector per line, and a blank line between rule blocks, including inside `@media`. Write fractional numbers with a leading zero (`0.75rem`).

## Own Interaction Lifecycles

- Keep each interaction's guards, transitions, completion, cancellation, and cleanup together.
- Separate unrelated lifecycles.
- Coordinate global registrations at the narrowest shared owner; keep instance resources with their instance.
- Pair listeners, observers, timers, subscriptions, and external instances with cleanup on completion, cancellation, dependency changes, and unmount.

### Open Modals

- From an action, call `openModal(Component, { ...data, onSave })` using [useOpenModal](../../frontend/src/common/components/Modal/hooks/useOpenModal.ts). The app host mounts the supplied instance and removes its content, draft, and callbacks on close. Use a selection ID as the hook's scope when a dialog belongs to the current selection.
- The shared [Modal](../../frontend/src/common/components/Modal/Modal.tsx) owns Save, feedback, submission locking, and dismissal. Its form body validates fields and attaches `formRef` when required data is ready. Save stays visible and disabled during loading or a required-data error.
- Opening a child suspends the parent and retains its draft. Closing the child restores the parent and its focus.
- The dedicated re-login dialog mounts only when authentication is required and closes after authentication succeeds.
- Follow the [modal scaffold](../../scripts/scaffold/frontend/components/modal.ts) for the form structure. Test mounting, submission feedback, dismissal, and handoffs in the [shared Modal suite](../../frontend/src/common/components/Modal/Modal.test.tsx). Test inputs and saved outcomes with the feature that owns them.
- ESLint (`local/modal-opening`, `local/form-modal-hook`, `local/form-modal-view`, `local/form-modal-record`) enforces opening via `useOpenModal()`, shared `Modal` caller props, form-modal hook return shape, view `form` binding, and target unions.

## Add Sidebar Navigation

The application shell owns sidebar destinations:

1. Connect the protected route in `app/App.tsx`.
2. Define permission-derived visibility in `useAppNavigation`.
3. Add the label and URL in `AppNavigation`.

Redirect aliases and public authentication routes do not need sidebar entries.
