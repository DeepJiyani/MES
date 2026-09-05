import { PaginatedResult } from '../dto/pagination.dto';

export function getPaginationParams(query?: { page?: number; pageSize?: number }) {
  const page = Math.max(1, Number(query?.page) || 1);
  const rawPageSize = Number(query?.pageSize) || 25;
  const pageSize = [25, 50, 100].includes(rawPageSize) ? rawPageSize : 25;
  const offset = (page - 1) * pageSize;
  return { page, pageSize, offset };
}

export function buildPaginatedResult<T>(
  data: T[],
  total: number,
  page: number,
  pageSize: number,
): PaginatedResult<T> {
  const totalPages = total > 0 ? Math.ceil(total / pageSize) : 1;
  return {
    data,
    page,
    pageSize,
    total,
    totalPages,
  };
}
