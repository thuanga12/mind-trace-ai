/** @type {import('next').NextConfig} */
const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
// Avoid Windows IPv6 ::1 resolution stall when proxying to local uvicorn (IPv4 127.0.0.1)
const proxyApiUrl = rawApiUrl.replace("://localhost:", "://127.0.0.1:");

const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  experimental: {
    proxyTimeout: 120_000,
  },
  images: {
    domains: ["images.unsplash.com", "api.dicebear.com"],
  },
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${proxyApiUrl}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;

