import { createRow, listRows } from '@/lib/crud-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = () => listRows('watchlist_lists');
export const POST = (request: Request) => createRow('watchlist_lists', request);
