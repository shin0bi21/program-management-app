import { BadRequestError } from '../errors.ts';
import { sql } from '../db/client.ts';
import type { PendingQuery, Row } from 'postgres';
import type { CursorPage } from '../../contracts/common/validation/queryParams.ts';

export const BATCH_SIZE = 50;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

interface ListCursor {
  value: string | number | null;
  id: string;
}

interface QueryPagination {
  /** Trusted nullable SQL text, date, or finite numeric expression against the query's `row` alias. */
  sortValue: PendingQuery<Row[]>;
  direction: 'asc' | 'desc';
  cursor?: string;
}

/**
 * Returns up to 50 rows from an already scoped and filtered query.
 * Rows must have UUID IDs; sort expressions reference the `row` alias and
 * `cursor_value` is reserved. Nulls sort last in both directions, with UUID ties
 * following the selected direction. Cursor values retain the driver's strings,
 * finite numbers, or null without conversion. Exact decimals outside JavaScript
 * precision must remain strings.
 * @param rowsQuery - Unexecuted canonical rows with domain access and filters already applied.
 * @param pagination - Trusted sort expression, direction, optional cursor.
 * @returns A bounded cursor page without internal cursor values.
 * @example paginateQuery(rows, { sortValue: sql`LOWER("row".name)`, direction: 'asc' })
 */
export async function paginateQuery<T extends { id: string }>(
  rowsQuery: PendingQuery<T[]>,
  pagination: QueryPagination,
): Promise<CursorPage<T>> {
  // 1. Match the cursor boundary to the selected sort and UUID tie-breaker.
  const cursor = decodeCursor(pagination.cursor);
  const { sortValue, direction } = pagination;
  const sortDirection = direction === 'asc' ? sql`ASC` : sql`DESC`;
  const comparison = direction === 'asc' ? sql`>` : sql`<`;
  let cursorFilter = sql`TRUE`;
  if (cursor) {
    if (cursor.value === null) {
      cursorFilter = sql`${sortValue} IS NULL AND "row".id ${comparison} ${cursor.id}::uuid`;
    } else {
      cursorFilter = sql`(${sortValue} IS NULL
        OR (${sortValue}, "row".id) ${comparison} (${cursor.value}, ${cursor.id}::uuid))`;
    }
  }

  // 2. Fetch one extra row to determine whether another page exists.
  const rows = await sql<Array<T & { cursorValue: ListCursor['value'] }>>`
    SELECT "row".*, ${sortValue} AS cursor_value
    FROM (${rowsQuery}) "row"
    WHERE ${cursorFilter}
    ORDER BY ${sortValue} ${sortDirection} NULLS LAST, "row".id ${sortDirection}
    LIMIT ${BATCH_SIZE + 1}
  `;

  // 3. Drop the extra row and the reserved sort column, and derive the next cursor.
  const hasMore = rows.length > BATCH_SIZE;
  const visible = hasMore ? rows.slice(0, BATCH_SIZE) : rows;
  const last = visible.at(-1);
  const nextCursor = hasMore && last ? encodeCursor({ value: last.cursorValue, id: last.id }) : null;
  // Each row is T plus cursor_value, so removing that column leaves T, including row unions.
  const pageRows = visible.map(({ cursorValue: _cursorValue, ...row }) => row as unknown as T);
  return { rows: pageRows, nextCursor };
}

/**
 * Encodes a sort value and UUID tie-breaker for the next page.
 * @param cursor - Last visible row's text, finite numeric, or null sort value and UUID.
 * @example encodeCursor({ value: 'alpha', id }) // base64url JSON cursor
 */
function encodeCursor(cursor: ListCursor) {
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

/**
 * Decodes a cursor, rejecting invalid JSON, sort values, or UUIDs with a 400 error.
 * @param cursor - Optional base64url cursor from a previous page.
 * @example decodeCursor(undefined) // null
 */
function decodeCursor(cursor?: string): ListCursor | null {
  if (!cursor) return null;

  try {
    const cursorJson = Buffer.from(cursor, 'base64url').toString('utf8');
    const parsed: unknown = JSON.parse(cursorJson);

    if (parsed === null || typeof parsed !== 'object') {
      throw new Error('Invalid cursor');
    }

    const { value, id } = parsed as Partial<ListCursor>;
    const isText = typeof value === 'string';
    const isFiniteNumber = typeof value === 'number' && Number.isFinite(value);
    if (value !== null && !isText && !isFiniteNumber) {
      throw new Error('Invalid cursor');
    }

    if (typeof id !== 'string') {
      throw new Error('Invalid cursor');
    }

    if (!UUID_PATTERN.test(id)) {
      throw new Error('Invalid cursor');
    }

    return { value, id };
  } catch {
    throw new BadRequestError('Invalid pagination cursor');
  }
}
