import type { MetadataRoute } from "next"

const ICON_SIZES = [72, 96, 128, 144, 152, 192, 384, 512] as const

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Chessticize",
    short_name: "Chessticize",
    description: "Improve your chess skills with tactical training and game analysis",
    start_url: "/puzzle-sprint",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#f8fafc",
    theme_color: "#2563eb",
    categories: ["games", "education"],
    icons: [
      ...ICON_SIZES.map((size) => ({
        src: `/icons/icon-${size}x${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "any" as const,
      })),
      { src: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" as const },
    ],
  }
}
