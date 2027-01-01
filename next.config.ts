import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV === 'development';

const config: NextConfig = dev
  ? {
      skipTrailingSlashRedirect: true,
      rewrites: async () => [{ source: '/api/:path*', destination: 'http://127.0.0.1:8081/api/:path*' }],
    }
  : { output: 'export', trailingSlash: true };

export default config;
