# TypeScript Contracts

Define boundary types in source so callers can understand inputs and results.
Document constraints and behavior that types cannot express using
[Code Documentation](documentation.md).

## Type Declarations

- Explicitly type function inputs. Allow contextual inference for callbacks when
  a typed caller establishes their parameter types, such as array methods,
  query callbacks, and component event handlers.
- Infer returns. Annotate a return only where it is the contract: API adapters
  (the actual async contract, such as `Promise<Task>`), shared utilities, and a
  hook whose annotation types the callbacks it returns, such as `use*Table`
  returning `TableColumnDef<Domain>[]`. Components, hooks, and private helpers
  otherwise infer their returns while still typing their inputs.
- Name data types, not behavior. Domain records, API inputs and results, and
  reference data get named types; hook results, action sets, and callbacks do
  not. Each component or hook declares the members it reads in terms of data
  types, such as `actions: { edit: (item: Hours) => void }`, and the caller's
  object is checked where it is passed. Do not export a hook's `ReturnType` or
  `Pick` from it downstream.
- When a component only forwards a prop to its own child or hook, take the type
  from that owner, such as `ComponentProps<typeof TaskActionsMenu>['actions']`,
  instead of restating it.
- Use named interfaces or type aliases for distinct object contracts at API,
  component, and hook boundaries. Reuse the canonical domain or library contract
  instead of repeating its structure. Derive subsets and endpoint shapes directly
  at method boundaries (`Partial<Domain>`, `Pick<Domain, ...>`, or an inline
  intersection like `AssignmentChanges & { program: Program }`) instead of
  introducing single-use wrapper aliases; reserve named `*Input` / `*Result`
  contracts for distinct shapes that need their own identity. Keep types beside
  their owner; follow
  [frontend type ownership](../frontend/01-ownership.md#place-types-and-utilities).
- Reuse an existing field's type directly, for example `Hours['type']`.
- Derive a union from its runtime list, for example
  `type HoursCategory = typeof HOURS_CATEGORIES[number]`.
- Infer local variables when the initializer expresses the intended type.
  Annotate contract objects, nullable values, empty collections, or complex
  expressions when needed to clarify or constrain their types.
- Supply generic type arguments when inference cannot establish the intended
  contract. Avoid repeating a type already established by an annotation or
  typed initializer. A response generic describes expected JSON; it does not
  validate the response at runtime.

```ts
interface SaveTaskInput {
  title: string;
}

export function saveTask(input: SaveTaskInput): Promise<Task> {
  const title = input.title.trim();
  const payload: SaveTaskInput = { title };
  return apiClient.post<Task>('/tasks', payload);
}
```

Here the input, payload, and return contracts are explicit; the local `title`
is inferred. The HTTP generic supplies a response type that the URL cannot infer.

## Data Shapes and Boundaries

- Prioritize consistent domain shapes, field names, units, and formats across persistence, APIs, frontend state, and forms.
- Format values for display without introducing artificial domain data. For example, do not turn a date-only value into a timestamp just to format it.
- Convert representations only at boundaries that require it. Keep necessary conversions explicit and local to that boundary, with one canonical representation for the domain value.
- Raise concerns when an existing contract or dependency would require conflicting shapes or extra adapters. Propose the simpler contract instead of silently adding conversions, duplicate representations, or compatibility layers to keep implementation moving.
- Resolve issues within the authorized scope and flag broader decisions for discussion.

Follow [Dates and Times](../workflows/date-and-time.md) for canonical date/time shapes and
the boundaries where timezone conversion is required.
