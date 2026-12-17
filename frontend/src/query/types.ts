export interface CursorRequest<TKey extends string = string> {
  key: TKey;
  direction: 'asc' | 'desc';
  cursor?: string | null;
}
