/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@cuub/core", "@cuub/theme"],
  async headers() {
    return [
      {
        source: "/:path*",
        // No CSP frame-ancestors (or X-Frame-Options): framing is allowed by default, and
        // Framer's Embed refuses any page that sends frame-ancestors, even `*`.
        headers: [
          { key: "Permissions-Policy", value: "geolocation=*" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET, POST, PATCH, OPTIONS" },
          { key: "Access-Control-Allow-Headers", value: "Content-Type, manufacture_id, sticker_type" },
        ],
      },
    ];
  },
  async rewrites() {
    return {
      // Circle photo page on its own host: circle.cuub.tech/ shows it instead of the map.
      // Runs before the app's "/" page; its assets and API already live under /circle and /api/circle.
      beforeFiles: [
        { source: "/", has: [{ type: "host", value: "circle\\..+" }], destination: "/circle/index.html" },
      ],
      afterFiles: [
        { source: "/map", destination: "/" },
        { source: "/map.html", destination: "/" },
        // Circle photo page: a static site in public/circle. Its <base href="/circle/"> resolves
        // its relative asset paths, so it works at /circle (Next drops the trailing slash) and in a Framer embed.
        { source: "/circle", destination: "/circle/index.html" },
      ],
    };
  },
};

export default nextConfig;
