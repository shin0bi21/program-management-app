import type { Insertable, Selectable, Updateable } from 'kysely';
import type { DB } from './database.ts';

type CamelCase<S extends string> =
  S extends `${infer Head}_${infer Tail}`
    ? `${Head}${Capitalize<CamelCase<Tail>>}`
    : S;

type CamelKeys<T> = {
  [K in keyof T as K extends string ? CamelCase<K> : K]: T[K];
};

type NullableOptional<T> = {
  [K in keyof T as null extends T[K] ? never : K]: T[K];
} & {
  [K in keyof T as null extends T[K] ? K : never]?: T[K];
};

// The client reads TIMESTAMPTZ columns as ISO strings; see db/client.ts.
type ReadValue<V> = V extends Date ? string : V;

export type DbRow<T> = {
  [K in keyof Selectable<T> as K extends string ? CamelCase<K> : K]: ReadValue<Selectable<T>[K]>;
};

export type DataTable = { [K in keyof DB]: 'id' extends keyof DB[K] ? K : never }[keyof DB];
export type DbInsert<T extends DataTable> = NullableOptional<CamelKeys<Omit<Insertable<DB[T]>, 'created_at' | 'created_by'>>>;
export type DbUpdate<T extends DataTable> = CamelKeys<Omit<Updateable<DB[T]>, 'created_at' | 'created_by'>>;
