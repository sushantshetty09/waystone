/** @type {import('next').NextConfig} */

const isProd = process.env.NODE_ENV === "production";

function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return "";
  }
}

function wsOf(url) {
  return originOf(url).replace(/^http/, "ws");
}

// Browsers may only talk to these hosts. Everything else is blocked.
const connectSources = [
  "'self'",
  originOf(process.env.NEXT_PUBLIC_SUPABASE_URL || ""),
  wsOf(process.env.NEXT_PUBLIC_SUPABASE_URL || ""),
  originOf(process.env.NEXT_PUBLIC_WS_URL || ""),
  wsOf(process.env.NEXT_PUBLIC_WS_URL || ""),
  "https://router.project-osrm.org",
  "https://nominatim.openstreetmap.org",
].filter(Boolean);

const contentSecurityPolicy = [
  "default-src 'self'",
  // Next.js needs its inline bootstrap script. Removing this needs a per-request nonce.
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.tile.openstreetmap.org",
  "font-src 'self' data:",
  `connect-src ${connectSources.join(" ")}`,
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  ...(isProd ? [{ key: "Content-Security-Policy", value: contentSecurityPolicy }] : []),
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: `${process.env.BACKEND_URL || "http://localhost:8000"}/:path*`,
      },
      {
        source: "/socket.io/:path*",
        destination: `${process.env.WS_URL || "http://localhost:3001"}/socket.io/:path*`,
      },
    ];
  },
};

export default nextConfig;
