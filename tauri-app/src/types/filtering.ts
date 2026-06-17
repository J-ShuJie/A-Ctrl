export interface RecordFilters {
  dateFrom: string;
  dateTo: string;
  fieldValues: Record<string, string[]>;
}

export interface FilterValueOption {
  value: string;
  label: string;
  count: number;
}

export interface FilterFieldOption {
  key: string;
  label: string;
  scope: "built_in" | "custom";
  values: FilterValueOption[];
}

export interface RecordFilterFieldEntry {
  key: string;
  label: string;
  values: string[];
}
