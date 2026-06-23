/**
 * Next.js configuration.
 * We keep this minimal on purpose — the prototype doesn't need custom webpack,
 * redirects, or image domains. `reactStrictMode` surfaces subtle bugs during
 * development by double-invoking certain lifecycles.
 *
 * @type {import('next').NextConfig}
 */
const nextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
