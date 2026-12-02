import { NextResponse } from "next/server";
import { listBrandKnowledge } from "@/lib/brand/brand-knowledge-service";

function csvCell(value: unknown): string {
  const s = value == null ? "" : String(value);
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ brandId: string }> },
) {
  const { brandId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(brandId)) {
    return NextResponse.json({ error: "Invalid brand id." }, { status: 400 });
  }

  let rows;
  try {
    rows = await listBrandKnowledge(brandId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unable to load knowledge.";
    const status = msg.includes("Authentication") ? 401 : msg.includes("not found") ? 404 : 500;
    return NextResponse.json({ error: msg }, { status });
  }

  const format = new URL(request.url).searchParams.get("format") === "csv" ? "csv" : "json";

  if (format === "csv") {
    const headers = ["id", "title", "knowledge_type", "source_type", "source_url", "review_status", "version", "content", "created_at", "updated_at"];
    const lines = [
      headers.join(","),
      ...rows.map((r) => {
        const meta = r.metadata && typeof r.metadata === "object" && !Array.isArray(r.metadata)
          ? (r.metadata as Record<string, unknown>)
          : {};
        const version = typeof meta.version === "number" ? meta.version : 1;
        return [
          r.id,
          r.title ?? "",
          r.knowledge_type,
          r.source_type,
          r.source_url ?? "",
          r.review_status,
          version,
          r.content,
          r.created_at,
          r.updated_at,
        ]
          .map(csvCell)
          .join(",");
      }),
    ];
    return new NextResponse(lines.join("\n"), {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="brand-knowledge-${brandId.slice(0, 8)}.csv"`,
      },
    });
  }

  return new NextResponse(JSON.stringify({ brandId, count: rows.length, records: rows }, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="brand-knowledge-${brandId.slice(0, 8)}.json"`,
    },
  });
}
