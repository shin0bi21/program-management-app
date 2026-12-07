import type { FilterCardCategory, FilterCardValues } from '../FilterCard/types';

export type PageView = 'table' | 'calendar';

export interface PageSearchPreferences {
  appliedValue: string;
  apply: (search: string) => void;
}

export interface PageFilterPreferences<Values extends FilterCardValues = FilterCardValues> {
  definitions: FilterCardCategory<Extract<keyof NoInfer<Values>, string>>[];
  values: Values;
  apply: (patch: Partial<NoInfer<Values>>) => void;
}

export interface PagePreferences<Values extends FilterCardValues = FilterCardValues> {
  /** Whether page preferences have restored. The toolbar inputs and data views mount when ready. */
  ready: boolean;
  search?: PageSearchPreferences;
  filters?: PageFilterPreferences<Values>;
  view?: PageView;
  setView?: (view: PageView) => void;
}
