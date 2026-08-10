import { deleteRow, updateRow } from '@/lib/crud-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const PATCH = (request: Request, { params }: { params: { id: string } }) =>
  updateRow('watchlist_lists', params.id, request);

export const DELETE = (_request: Request, { params }: { params: { id: string } }) =>
  deleteRow('watchlist_lists', params.id);
