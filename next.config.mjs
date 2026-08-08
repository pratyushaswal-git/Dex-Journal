import withSerwistInit from '@serwist/next';

/**
 * Serwist precaches the static shell so a PWA cold launch paints without
 * touching the network. Disabled in development, where a service worker
 * caching build output fights hot reload.
 */
const withSerwist = withSerwistInit({
  swSrc: 'app/sw.ts',
  swDest: 'public/sw.js',
  disable: process.env.NODE_ENV === 'development',
  // The sync routes are authenticated and mutating; they must never be
  // precached, and the worker's runtime rules keep them off the cache too.
  exclude: [/\/api\//],
});

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
};

export default withSerwist(nextConfig);
