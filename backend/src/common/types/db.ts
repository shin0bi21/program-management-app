import type { Selectable } from "kysely";

type CamelCase<S extends string> =
  S extends `${infer Head}_${infer Tail}`
    ? `${Head}${Capitalize<CamelCase<Tail>>}`
    : S;

// The client reads TIMESTAMPTZ columns as ISO strings; see db/client.ts.
type ReadValue<V> = V extends Date ? string : V;

export type DbRow<T> = {
  [K in keyof Selectable<T> as K extends string ? CamelCase<K> : K]: ReadValue<Selectable<T>[K]>;
};
