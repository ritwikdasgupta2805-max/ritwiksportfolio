/** @type {import('next').NextConfig} */
const staticExport = process.env.STATIC_EXPORT === "1";
const nextConfig = {
  reactStrictMode: true,
  devIndicators: false,
  ...(staticExport ? { output: "export", assetPrefix: ".", images: { unoptimized: true } } : {}),
};
export default nextConfig;
