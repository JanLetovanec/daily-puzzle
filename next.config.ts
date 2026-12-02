import type { NextConfig } from "next";

const isProduction = process.env.NODE_ENV === "production";
const DEFAULT_PAGE_EXTENSIONS = ["tsx", "ts", "jsx", "js"];

// Dev tools (level editor, icon drafts: page.dev.tsx, route.dev.ts) only exist in dev; static export also forbids their POST routes.
const nextConfig: NextConfig = {
  output: isProduction ? "export" : undefined,
  pageExtensions: isProduction ? DEFAULT_PAGE_EXTENSIONS : [...DEFAULT_PAGE_EXTENSIONS, "dev.tsx", "dev.ts"],
  basePath: isProduction ? "/daily-puzzle" : "",
  trailingSlash: true,
  images: {
    unoptimized: true,
    disableStaticImages: true,
  },
  turbopack: {
    rules: {
      "*.svg": {
        loaders: [
          {
            loader: "@svgr/webpack",
            // SVGO strips attributes like stroke="none" that guard parts of an icon from CSS-inherited styles.
            options: { svgo: false },
          },
        ],
        as: "*.js",
      },
    },
  },
};

export default nextConfig;
