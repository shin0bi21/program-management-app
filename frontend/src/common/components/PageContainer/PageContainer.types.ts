import type { FilterCardCategory, FilterCardValues } from '../FilterCard/types';

type PageView = 'table' | 'calendar';

export interface PageSearchPreferences {
  appliedValue: string;
  apply: (search: string) => void;
}

export interface PageFilterPreferences<Values extends FilterCardValues = FilterCardValues> {
  definitions: (Omit<FilterCardCategory, 'id'> & { id: Extract<keyof NoInfer<Values>, string> })[];
  values: Values;
  apply: (patch: Partial<NoInfer<Values>>) => void;
}

interface PagePreferenceGroups<Values extends FilterCardValues> {
  /** Whether page preferences have restored. The toolbar inputs and data views mount when ready. */
  ready: boolean;
  search?: PageSearchPreferences;
  filters?: PageFilterPreferences<Values>;
  table?: {
    hiddenColumns: string[];
    setHiddenColumns: (keys: string[]) => void;
  };
}

export type PagePreferences<Values extends FilterCardValues = FilterCardValues> = PagePreferenceGroups<Values> & (
  | { view?: never; setView?: never }
  | { view: PageView; setView: (view: PageView) => void }
);

export type PageViewPreferences<Values extends FilterCardValues = FilterCardValues> = PagePreferenceGroups<Values> & {
  view: PageView;
  setView: (view: PageView) => void;
};
