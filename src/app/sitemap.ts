import type { MetadataRoute } from "next";

const BASE_URL = "https://arstarcom.vercel.app";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: BASE_URL + "/", changeFrequency: "weekly", priority: 1 },
    { url: BASE_URL + "/features", changeFrequency: "monthly", priority: 0.8 },
    { url: BASE_URL + "/workflows", changeFrequency: "monthly", priority: 0.7 },
    { url: BASE_URL + "/integrations", changeFrequency: "weekly", priority: 0.8 },
    { url: BASE_URL + "/support", changeFrequency: "monthly", priority: 0.6 },
    { url: BASE_URL + "/privacy-policy", changeFrequency: "monthly", priority: 0.3 },
    { url: BASE_URL + "/terms-of-service", changeFrequency: "monthly", priority: 0.3 },
  ];
}
