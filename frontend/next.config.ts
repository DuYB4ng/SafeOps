import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  agentRules: false,
  allowedDevOrigins: ['127.0.0.1'],
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin-allow-popups' }],
      },
    ];
  },
  async redirects() {
    return [
      { source: '/reports', destination: '/', permanent: false },
      { source: '/reports/:path*', destination: '/:path*', permanent: false },
    ];
  },
};

export default nextConfig;
