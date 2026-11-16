import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: [
      "/dashboard/", "/api/", "/auth/", "/login", "/signup", "/plan-studio", "/ideation-studio",
    ] }],
    sitemap: "https://social-media-brandmind.vercel.app/sitemap.xml",
  };
}
