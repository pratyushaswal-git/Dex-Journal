import { pullDeltas, pushMutation } from '@/lib/sync-route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = (request: Request) => pullDeltas('watchlist', request);
export const POST = (request: Request) => pushMutation('watchlist', request);
