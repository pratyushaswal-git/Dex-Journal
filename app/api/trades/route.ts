import { pullDeltas, pushMutation } from '@/lib/sync-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = (request: Request) => pullDeltas('trades', request);
export const POST = (request: Request) => pushMutation('trades', request);
