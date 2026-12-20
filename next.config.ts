import type { NextConfig } from "next";
import pkg from "./package.json";

// Exportación estática: se sirve gratis desde Firebase Hosting (plan Spark), sin servidor.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // Versión de la app (package.json), visible en el menú y en Ajustes.
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version },
};

export default nextConfig;
