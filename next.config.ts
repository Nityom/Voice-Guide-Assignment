import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // music-metadata is ESM-only; tell Next.js to bundle it on the server side
  serverExternalPackages: ['music-metadata'],
};

export default nextConfig;
