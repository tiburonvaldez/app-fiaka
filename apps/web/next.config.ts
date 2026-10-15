import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@fiaka/shared', '@fiaka/database'],
  // El ESLint del monorepo (v9) no es compatible con `next lint`: los tipos se validan con `tsc` (npm run type-check).
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
