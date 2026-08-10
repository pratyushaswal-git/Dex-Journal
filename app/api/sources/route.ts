import { createRow, listRows } from '@/lib/crud-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = () => listRows('sources');
export const POST = (request: Request) => createRow('sources', request);
