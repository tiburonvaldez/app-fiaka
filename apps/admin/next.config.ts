import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@fiaka/shared', '@fiaka/database'],
};

export default nextConfig;
