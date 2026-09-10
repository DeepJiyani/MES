/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: 'http://127.0.0.1:3001/api/v1/:path*',
      },
      {
        source: '/auth/:path*',
        destination: 'http://127.0.0.1:3001/api/v1/auth/:path*',
      },
    ];
  },

  async redirects() {
    return [
      {
        source: '/store',
        destination: '/inward',
        permanent: false,
      },
      {
        source: '/execution',
        destination: '/planning',
        permanent: false,
      },
      {
        source: '/hr',
        destination: '/dashboard',
        permanent: false,
      },
      {
        source: '/hr/:path*',
        destination: '/dashboard',
        permanent: false,
      },
      {
        source: '/payroll',
        destination: '/dashboard',
        permanent: false,
      },
      {
        source: '/payroll/:path*',
        destination: '/dashboard',
        permanent: false,
      },
      {
        source: '/reports',
        destination: '/dashboard',
        permanent: false,
      },
      {
        source: '/reports/:path*',
        destination: '/dashboard',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
