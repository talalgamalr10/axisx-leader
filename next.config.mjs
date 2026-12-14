/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: { serverActions: { bodySizeLimit: '2mb' } },
  async redirects() {
    return [
      { source: '/follow', destination: '/', permanent: false },
      { source: '/team', destination: '/members?v=map', permanent: false },
      { source: '/book', destination: '/brain', permanent: false },
      { source: '/ideas', destination: '/brain', permanent: false },
      { source: '/notes', destination: '/brain', permanent: false },
    ];
  },
};
export default nextConfig;
