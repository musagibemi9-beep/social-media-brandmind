import { ImageResponse } from "next/og";

export const alt = "BrandMind — All your social media in one place";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The social preview uses the same approved brand asset as the app.
// If the public file cannot be read, the preview still renders a legible title.
export default async function OpenGraphImage() {
  let logo: string | null = null;
  try {
    const response = await fetch("https://social-media-brandmind.vercel.app/brandmind-logo.svg", {
      next: { revalidate: 86400 },
    });
    if (response.ok) {
      const svg = await response.text();
      const match = svg.match(/href="(data:image\\/webp;base64,[A-Za-z0-9+/=]+)"/);
      if (match) logo = match[1];
    }
  } catch {
    // The text-only fallback remains useful and never blocks site rendering.
  }
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center",
      padding: 72, background: "linear-gradient(135deg,#07112f,#101354 62%,#4812a5)",
      color: "white", fontFamily: "sans-serif" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
        {logo ? <img src={logo} width={172} height={172} alt="" /> : null}
        <div style={{ fontSize: 76, fontWeight: 800, letterSpacing: -3 }}>BrandMind</div>
        <div style={{ fontSize: 35, color: "#d2ecff" }}>All your social media. One place.</div>
      </div>
    </div>,
    size,
  );
}
