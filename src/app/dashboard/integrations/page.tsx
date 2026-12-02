import AppIcon from "@/components/app-icon";
import DriveConnection from "@/components/drive-connection";
import MediaSourceIcon from "@/components/media-source-icon";
import { CLOUD_PROVIDERS } from "@/lib/integrations/cloud-providers";
import Link from "next/link";
import { adobeExpressConfig } from "@/lib/integrations/adobe-express-config";
import { canvaConfig } from "@/lib/integrations/canva-config";
import { drivePickerConfig } from "@/lib/integrations/drive-picker-config";
import { dropboxPickerConfig } from "@/lib/integrations/dropbox-picker-config";
import { oneDrivePickerConfig } from "@/lib/integrations/onedrive-config";
import { loadIntegrationReadinessMatrix } from "@/lib/integrations/integration-readiness";
import { summarizeIntegrationReadinessCounts } from "@/lib/integrations/integration-readiness-catalog";
import { listMyWorkspacesAndBrands, getActiveWorkspace } from "@/lib/workspaces/workspace-service";

const supported = new Set<string>(["drive", "dropbox", "onedrive", "canva", "adobe"]);
const descriptions: Record<string, string> = {
  drive: "Select media from Drive",
  dropbox: "Choose individual cloud files",
  onedrive: "Browse authorized files",
  sharepoint: "Team document libraries",
  box: "Cloud files and media",
  icloud: "Manual file transfer",
  canva: "Design exports",
  adobe: "Create and return artwork",
};

export default async function IntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<{ brandId?: string; q?: string; category?: string; driveStatus?: string; oneDriveStatus?: string; canvaStatus?: string }>;
}) {
  const params = await searchParams;
  const workspaces = await listMyWorkspacesAndBrands();
  const active = await getActiveWorkspace(workspaces);
  const brands = (active?.brands ?? []).filter((b) => b.status !== "archived");
  const selected = params.brandId ? brands.find((b) => b.id === params.brandId) : active?.brands.find((b) => b.status !== "archived");
  const selectedWorkspace = workspaces.find((w) => w.brands.some((b) => b.id === selected?.id));

  const drive = drivePickerConfig(selectedWorkspace?.id);
  const oneDrive = oneDrivePickerConfig(selectedWorkspace?.id);
  const ready: Record<string, boolean> = {
    drive: Boolean(drive),
    dropbox: Boolean(dropboxPickerConfig(selectedWorkspace?.id)),
    onedrive: Boolean(oneDrive),
    canva: Boolean(canvaConfig(selectedWorkspace?.id)),
    adobe: Boolean(adobeExpressConfig(selectedWorkspace?.id)),
  };

  const matrix = await loadIntegrationReadinessMatrix({
    workspaceId: selectedWorkspace?.id ?? active?.id,
    brandId: selected?.id ?? null,
  });
  const matrixByKey = new Map(matrix.map((item) => [item.key, item]));
  const counts = summarizeIntegrationReadinessCounts(matrix);

  const driveMessages: Record<string, string> = {
    connected: "Google Drive connected.",
    authorization_expired: "The authorization session expired. Start the connection again.",
    not_authorized: "This account or brand is not authorized for the Drive pilot.",
    setup_required: "Google Drive connection is temporarily unavailable.",
    cancelled: "Drive authorization was cancelled.",
    authorization_failed: "Google authorization could not complete. Try connecting again.",
    scope_mismatch: "Google returned permissions outside the selected-file scope. The connection was not saved.",
    no_refresh_token: "Google did not issue a renewable authorization. Reconnect and grant consent.",
    storage_failed: "The authorization could not be stored.",
  };

  const accountsHref = selected ? "/dashboard/brands/" + encodeURIComponent(selected.id) + "/social-accounts" : "/dashboard/brands?setup=1";
  const crmHref = (path: string) => path + (selected ? "?brand=" + encodeURIComponent(selected.id) : "");
  const query = (params.q ?? "").trim().slice(0, 100);
  const category = params.category === "Storage" || params.category === "Creative" ? params.category : "All";
  const shown = CLOUD_PROVIDERS.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      [p.name, p.category, descriptions[p.key]].join(" ").toLowerCase().includes(query.toLowerCase()),
  );

  const card = "flex min-w-0 flex-col gap-2 rounded-lg border p-4";
  const border = { borderColor: "var(--ar-ui-line)", background: "var(--ar-ui-panel)" };
  const muted = { color: "var(--ar-ui-muted)" };
  const ink = { color: "var(--ar-ui-ink)" };
  const action = "inline-flex min-h-9 items-center self-start rounded-md border px-3 py-1.5 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

  const links = [
    {
      name: "Social accounts",
      icon: "users",
      badge: `${counts.operationalWithPrerequisites} core pathways`,
      description: "Authorize social channels for the selected brand.",
      href: accountsHref,
      label: "Manage channels",
    },
    {
      name: "External AI & agents",
      icon: "bot",
      badge: matrixByKey.get("mcp")?.serverConfigured ? "OAuth 2.1 active" : "Setup needed",
      description: "Scoped MCP connections. Auto-publishing stays disabled.",
      href: "/dashboard/agents",
      label: "Open agents",
    },
    {
      name: "WhatsApp Business",
      icon: "message-circle",
      badge: matrixByKey.get("whatsapp_business")?.classificationLabel ?? "Setup-gated",
      description: "CRM messaging setup and Meta business permissions.",
      href: crmHref("/dashboard/crm/whatsapp"),
      label: "Open setup",
    },
    {
      name: "Developer connections",
      icon: "terminal",
      badge: "Read-only diagnostics",
      description: "Review API and MCP configuration.",
      href: "/dashboard/settings?view=developer",
      label: "Open settings",
    },
  ];

  return (
    <main className="ar-workspace-directory ar-integrations-v2" style={{ maxWidth: 1200 }}>
      <header className="ar-directory-heading">
        <div>
          <h1>Integrations</h1>
          <p>Connect verified tools, pilot apps, and social channels.</p>
        </div>
        <Link href="/dashboard/tools" aria-label="All tools" className="inline-flex items-center gap-1.5">
          <AppIcon name="layout-grid" size={14} /> All tools
        </Link>
      </header>

      <section aria-label="Integration readiness summary" className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border px-4 py-3 text-xs" style={border}>
        <span className="font-semibold" style={ink}>Readiness matrix ({counts.total} tracked):</span>
        <span className="rounded-full border px-2.5 py-0.5 font-medium" style={border}>
          {counts.verifiedOperational + counts.operationalWithPrerequisites} ready with account prerequisites
        </span>
        <span className="rounded-full border px-2.5 py-0.5 font-medium" style={border}>
          {counts.pilotGated} pilot / workspace-gated
        </span>
        <span className="rounded-full border px-2.5 py-0.5 font-medium" style={border}>
          {counts.blocked} blocked by provider review or tier
        </span>
      </section>

      {params.canvaStatus && (
        <p role="status" className="rounded-md border p-3 text-sm" style={border}>
          {params.canvaStatus === "connected" ? "Canva connected." : params.canvaStatus === "cancelled" ? "Canva authorization cancelled." : "Canva connection could not complete. Try again."}
        </p>
      )}
      {params.oneDriveStatus && (
        <p role="status" className="rounded-md border p-3 text-sm" style={border}>
          {params.oneDriveStatus === "connected" ? "OneDrive connected." : params.oneDriveStatus === "cancelled" ? "OneDrive authorization cancelled." : "OneDrive could not connect. Try again."}
        </p>
      )}
      {params.driveStatus && driveMessages[params.driveStatus] && (
        <p role="status" className="rounded-md border p-3 text-sm" style={border}>
          {driveMessages[params.driveStatus]}
        </p>
      )}

      <section className="ar-integration-icon-section" aria-labelledby="connect-title">
        <div className="ar-integration-section-head">
          <h2 id="connect-title">Your connection tools</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {links.map((item) => (
            <article key={item.name} className={card} style={border}>
              <div className="flex items-center justify-between gap-2">
                <AppIcon name={item.icon} size={20} />
                <span className="rounded-full border px-2 py-0.5 text-[11px] font-medium" style={muted}>
                  {item.badge}
                </span>
              </div>
              <h3 className="text-sm font-semibold" style={ink}>{item.name}</h3>
              <p className="flex-1 text-xs leading-relaxed" style={muted}>{item.description}</p>
              <Link href={item.href} className={action} style={border}>{item.label}</Link>
            </article>
          ))}
        </div>
      </section>

      <section className="ar-integration-icon-section" aria-labelledby="import-title">
        <div className="ar-integration-section-head flex-wrap gap-3">
          <div>
            <h2 id="import-title">Cloud &amp; creative apps</h2>
            <p className="mt-1 text-xs" style={muted}>
              {selected ? "Pilot availability depends on workspace approval." : "Select a brand."}
            </p>
          </div>
          <form method="get" className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="import-brand">Brand</label>
            <select className="min-h-9 max-w-full rounded-md border px-2 text-sm" style={border} id="import-brand" name="brandId" required defaultValue={selected?.id ?? ""}>
              <option value="">Choose brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
            <input type="hidden" name="q" value={query} />
            <input type="hidden" name="category" value={category} />
            <button className={action} style={border}>Select</button>
          </form>
        </div>

        {params.brandId && !selected && (
          <p role="alert" className="my-2 text-sm" style={ink}>Brand unavailable. Choose an accessible brand.</p>
        )}

        <form method="get" className="mb-3 flex flex-wrap items-center gap-2">
          <input type="hidden" name="brandId" value={selected?.id ?? ""} />
          <label className="sr-only" htmlFor="app-search">Find an app</label>
          <input className="min-h-9 min-w-0 flex-1 rounded-md border px-3 text-sm" style={border} id="app-search" name="q" type="search" maxLength={100} defaultValue={query} placeholder="Find an app…" />
          <label className="sr-only" htmlFor="app-category">Category</label>
          <select className="min-h-9 rounded-md border px-2 text-sm" style={border} id="app-category" name="category" defaultValue={category}>
            <option>All</option>
            <option>Storage</option>
            <option>Creative</option>
          </select>
          <button className={action + " gap-1.5"} style={border}><AppIcon name="filter" size={13} /> Filter</button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => {
            const available = Boolean(ready[p.key] && selected);
            const matrixEntry = matrixByKey.get(p.key);
            const status = available
              ? (p.key === "adobe" ? "Development preview (pilot)" : "Workspace pilot active")
              : supported.has(p.key)
                ? selected
                  ? (matrixEntry?.serverConfigured ? "Pilot allowlist only" : "Unavailable — setup pending")
                  : "Choose a brand"
                : p.key === "icloud"
                  ? "Manual file transfer"
                  : "Planned — not implemented";

            return (
              <article key={p.key} className={card} style={border}>
                <div className="flex items-start gap-3">
                  <MediaSourceIcon name={p.key} size={28} />
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-semibold" style={ink}>{p.name}</h3>
                    <p className="mt-1 text-xs" style={muted}>{descriptions[p.key]}</p>
                  </div>
                </div>
                {p.key === "canva" && available && selected ? (
                  <DriveConnection key={"canva-" + selected.id} brandId={selected.id} provider="canva" />
                ) : p.key === "onedrive" && available && selected && oneDrive?.persistent ? (
                  <DriveConnection key={"onedrive-" + selected.id} brandId={selected.id} provider="onedrive" />
                ) : p.key === "drive" && available && selected ? (
                  drive?.persistent ? (
                    <DriveConnection key={selected.id} brandId={selected.id} />
                  ) : (
                    <>
                      <p className="text-xs" style={muted}>Saved connection unavailable</p>
                      <Link className={action} style={border} href={"/dashboard/content-studio?" + new URLSearchParams({ brandId: selected.id, importProvider: "drive" }).toString()}>
                        Choose files (temporary session)
                      </Link>
                    </>
                  )
                ) : (
                  <>
                    <p className="text-xs font-medium" style={ink}>{status}</p>
                    {available && selected ? (
                      <Link className={action + " bg-[#0F52BA] text-white"} href={"/dashboard/content-studio?" + new URLSearchParams({ brandId: selected.id, importProvider: p.key }).toString()}>
                        {p.key === "adobe" ? "Open editor" : "Choose files"}
                      </Link>
                    ) : !selected ? (
                      <Link className={action} style={border} href="/dashboard/brands">Choose brand</Link>
                    ) : (
                      <Link className={action} style={border} href={"/dashboard/content-studio?brandId=" + encodeURIComponent(selected.id)}>
                        Upload manually
                      </Link>
                    )}
                  </>
                )}
              </article>
            );
          })}
        </div>

        {!shown.length && (
          <p className="py-5 text-sm" role="status" style={muted}>No matching apps. Try a different search or category.</p>
        )}
      </section>

      <section className="ar-integration-icon-section">
        <h2>Communication and planning</h2>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {[
            { name: "Gmail", icon: "mail", description: "Mailbox sync unavailable · prepare email drafts in CRM.", href: crmHref("/dashboard/crm") + (selected ? "&" : "?") + "view=email", label: "Email drafts" },
            { name: "Google Calendar", icon: "calendar-check", description: "External sync unavailable · schedule campaigns in Calendar.", href: "/dashboard/calendar", label: "Publishing calendar" },
          ].map((item) => (
            <article key={item.name} className={card} style={border}>
              <AppIcon name={item.icon} size={20} />
              <h3 className="text-sm font-semibold" style={ink}>{item.name}</h3>
              <p className="text-xs" style={muted}>{item.description}</p>
              <Link href={item.href} className={action} style={border}>{item.label}</Link>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
