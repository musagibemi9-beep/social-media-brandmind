import Link from "next/link";

export default async function BrandStatusPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const { brandId } = await params;

  return (
    <main className="mx-auto max-w-3xl p-8">
      <div className="mb-6">
        <Link href={`/dashboard/brands/${brandId}`} className="text-sm underline">
          ← Back to brand
        </Link>
      </div>
      <section className="rounded-2xl border p-6">
        <p className="text-sm font-medium text-green-700">● Brand Brain ready</p>
        <h1 className="mt-2 text-2xl font-semibold">Brand Status</h1>
        <p className="mt-2 text-sm text-gray-600">
          Your brand intelligence workspace is ready for the next stage of content operations.
        </p>
      </section>
    </main>
  );
}
