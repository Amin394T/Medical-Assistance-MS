export type GridListOptions = {
  page?: number;
  pageSize?: number;
  search?: string;
  filters?: Record<string, string>;
  sort?: string;
  sortDesc?: boolean;
};

export type GridPage = {
  page: number;
  pageSize: number;
  offset: number;
};
