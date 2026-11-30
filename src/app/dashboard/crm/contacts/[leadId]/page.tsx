import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getActiveWorkspace, listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import CrmNav, { crmHref } from "../../crm-nav";
import { LEAD_OUTCOME_TYPES } from "@/lib/crm/outcome-validation";
import {
  addCrmContactEvent,
  recordCrmLeadOutcome,
  saveCrmEmailDraft,
  updateCrmContact,
} from "../../actions";

export const dynamic = "force-dynamic";

export default async function ContactPage({
  params,
  searchParams,
}: {
  params: Promise<{ leadId: string }>;
  searchParams: Promise<{ brand?: string; status?: string }>;
}) {
  const { leadId } = await params;
  const p = await searchParams;
  const db = await createClient();
  const { data: auth, error } = await db.auth.getClaims();
  if (error || !auth?.claims?.sub) return <main>Please sign in.</main>;

  const workspace = await getActiveWorkspace(await listMyWorkspacesAndBrands());
  const brand = workspace?.brands.find((b) => b.id === p.brand);
  if (!brand || !/^[0-9a-f-]{36}$/i.test(leadId)) {
    return (
      <main className="p-4">
        Contact unavailable. <Link href="/dashboard/crm">CRM</Link>
      </main>
    );
  }

  const leadResult = await db
    .from("brandmind_crm_leads")
    .select(
      "id,contact_name,company,email,phone,source,stage,notes,outcome_type,outcome_value,outcome_currency,outcome_notes,outcome_recorded_at,next_action,created_at",
    )
    .eq("brand_id", brand.id)
    .eq("id", leadId)
    .maybeSingle();

  const lead = leadResult.data;
  if (leadResult.error || !lead) {
    return (
      <main className="p-4">
        Contact unavailable. <Link href={crmHref("contacts", brand.id)}>Contacts</Link>
      </main>
    );
  }

  const [events, blocked, tasks, drafts] = await Promise.all([
    db
      .from("brandmind_crm_contact_events")
      .select("id,kind,body,created_at")
      .eq("brand_id", brand.id)
      .eq("lead_id", leadId)
      .order("created_at", { ascending: false })
      .limit(100),
    db
      .from("brandmind_crm_contact_events")
      .select("id", { count: "exact", head: true })
      .eq("brand_id", brand.id)
      .eq("lead_id", leadId)
      .eq("kind", "opt_out"),
    db
      .from("brandmind_crm_followups")
      .select("id,title,due_on,status")
      .eq("brand_id", brand.id)
      .eq("lead_id", leadId)
      .order("due_on")
      .limit(30),
    db
      .from("brandmind_crm_email_drafts")
      .select("id,subject,body,updated_at")
      .eq("brand_id", brand.id)
      .eq("lead_id", leadId)
      .eq("created_by", auth.claims.sub)
      .order("updated_at", { ascending: false })
      .limit(30),
  ]);

  const optOut = blocked.count !== null && blocked.count > 0;
  const unknown = !!blocked.error || blocked.count === null;
  const editable = brand.status !== "archived";
  const hidden = (
    <>
      <input type="hidden" name="brandId" value={brand.id} />
      <input type="hidden" name="leadId" value={leadId} />
    </>
  );
  const status: Record<string, string> = {
    saved: "Saved.",
    invalid: "Check details.",
    failed: "Could not save.",
    blocked: "Email drafts unavailable for this contact.",
  };

  return (
    <main className="ar-crm-compact ar-contact-profile">
      <header className="ar-simple-header">
        <div>
          <h1>{lead.contact_name}</h1>
          <small className="capitalize">
            {lead.stage} · {lead.source}
            {lead.outcome_type ? ` · ${lead.outcome_type.replace("_", " ")}` : ""}
          </small>
        </div>
        <Link href={crmHref("contacts", brand.id)}>Contacts</Link>
      </header>
      <CrmNav view="contacts" brandId={brand.id} />
      {p.status && status[p.status] && <p role="status">{status[p.status]}</p>}

      <div className="ar-crm-overview-grid">
        <section>
          <h2>Contact details</h2>
          <p>{lead.company}</p>
          <p>{lead.email}</p>
          <p>{lead.phone}</p>
          <p>{lead.notes}</p>
          <p className="ar-contact-permission" data-blocked={optOut || unknown}>
            {unknown ? "Permission unavailable" : optOut ? "Do not contact" : "Contact permission unverified"}
          </p>
          {editable && (
            <details>
              <summary>Edit details</summary>
              <form action={updateCrmContact} className="ar-contact-form">
                {hidden}
                <label>
                  Name
                  <input name="contactName" defaultValue={lead.contact_name} required minLength={2} maxLength={140} />
                </label>
                <label>
                  Business
                  <input name="company" defaultValue={lead.company ?? ""} maxLength={140} />
                </label>
                <label>
                  Email
                  <input name="email" type="email" defaultValue={lead.email ?? ""} maxLength={254} />
                </label>
                <label>
                  Phone
                  <input name="phone" defaultValue={lead.phone ?? ""} maxLength={40} />
                </label>
                <button>Save</button>
              </form>
            </details>
          )}
          {editable && !optOut && !unknown && (
            <details>
              <summary>Record opt-out</summary>
              <form action={addCrmContactEvent} className="ar-contact-form">
                {hidden}
                <input type="hidden" name="kind" value="opt_out" />
                <label>
                  Reason
                  <input name="body" required maxLength={2000} placeholder="Customer requested no contact" />
                </label>
                <label>
                  <input type="checkbox" name="confirmed" value="yes" required /> Confirm recorded request
                </label>
                <button>Record opt-out</button>
              </form>
            </details>
          )}
        </section>

        <section>
          <h2>Verified outcome</h2>
          {lead.outcome_type ? (
            <div className="mb-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs">
              <strong className="capitalize">{lead.outcome_type.replace("_", " ")}</strong>
              {lead.outcome_value !== null && lead.outcome_currency && (
                <p>
                  Value: {lead.outcome_currency} {Number(lead.outcome_value).toLocaleString()}
                </p>
              )}
              {lead.next_action && <p>Next: {lead.next_action}</p>}
              {lead.outcome_notes && <p>{lead.outcome_notes}</p>}
              {lead.outcome_recorded_at && (
                <small>Recorded {new Date(lead.outcome_recorded_at).toLocaleDateString("en-UG")}</small>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-600">No verified outcome recorded yet.</p>
          )}
          {lead.next_action && !lead.outcome_type && (
            <p className="mb-2 text-xs text-slate-700">Planned next action: {lead.next_action}</p>
          )}
          {editable && (
            <details open={!lead.outcome_type}>
              <summary>Record outcome</summary>
              <form action={recordCrmLeadOutcome} className="ar-contact-form">
                {hidden}
                <label>
                  Outcome
                  <select name="outcomeType" defaultValue={lead.outcome_type ?? "lead"}>
                    {LEAD_OUTCOME_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replace("_", " ")}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Value (optional)
                  <input
                    name="outcomeValue"
                    type="number"
                    min="0"
                    step="0.01"
                    defaultValue={lead.outcome_value ?? ""}
                    placeholder="0.00"
                  />
                </label>
                <label>
                  Currency
                  <input name="outcomeCurrency" maxLength={3} defaultValue={lead.outcome_currency ?? "USD"} />
                </label>
                <label>
                  Next action
                  <input
                    name="nextAction"
                    maxLength={240}
                    defaultValue={lead.next_action ?? ""}
                    placeholder="Schedule call or send quote"
                  />
                </label>
                <label>
                  Outcome notes
                  <textarea name="outcomeNotes" maxLength={1000} rows={2} defaultValue={lead.outcome_notes ?? ""} />
                </label>
                <button>Save outcome</button>
              </form>
            </details>
          )}
        </section>

        <section>
          <h2>Follow-ups</h2>
          {tasks.error ? (
            <p>Unavailable.</p>
          ) : tasks.data?.length ? (
            tasks.data.map((t) => (
              <div className="ar-crm-recent" key={t.id}>
                <strong>{t.title}</strong>
                <span>
                  {t.due_on} · {t.status}
                </span>
              </div>
            ))
          ) : (
            <p>No follow-ups</p>
          )}
          <Link href={crmHref("followups", brand.id)}>Follow-ups</Link>
        </section>

        <section>
          <h2>Activity timeline</h2>
          {editable && (
            <form action={addCrmContactEvent} className="ar-contact-form">
              {hidden}
              <input type="hidden" name="kind" value="note" />
              <label>
                Note
                <textarea name="body" required maxLength={2000} rows={3} />
              </label>
              <button>Add note</button>
            </form>
          )}
          {events.error ? (
            <p>Activity unavailable.</p>
          ) : (
            events.data?.map((e) => (
              <article key={e.id} className="ar-lead-card">
                <small>
                  {e.kind === "opt_out" ? "Opt-out" : "Note"} · {new Date(e.created_at).toLocaleDateString("en-UG")}
                </small>
                <p>{e.body}</p>
              </article>
            ))
          )}
          <small>Added {new Date(lead.created_at).toLocaleDateString("en-UG")}</small>
        </section>

        <section>
          <h2>Email drafts</h2>
          <small>Private drafts · no sending</small>
          {drafts.error ? (
            <p>Drafts unavailable.</p>
          ) : (
            drafts.data?.map((d) => (
              <details key={d.id}>
                <summary>{d.subject}</summary>
                {editable && !optOut && !unknown && lead.email ? (
                  <form action={saveCrmEmailDraft} className="ar-contact-form">
                    {hidden}
                    <input type="hidden" name="draftId" value={d.id} />
                    <label>
                      Subject
                      <input name="subject" defaultValue={d.subject} required maxLength={200} />
                    </label>
                    <label>
                      Message
                      <textarea name="body" defaultValue={d.body} required maxLength={8000} rows={5} />
                    </label>
                    <button>Save draft</button>
                    <a
                      className="ar-crm-contact-link"
                      href={"/api/crm/email/draft/" + encodeURIComponent(d.id) + "?brand=" + encodeURIComponent(brand.id)}
                    >
                      Download saved .eml
                    </a>
                  </form>
                ) : (
                  <p className="whitespace-pre-wrap">{d.body}</p>
                )}
              </details>
            ))
          )}
          {editable && !optOut && !unknown && lead.email && (
            <details>
              <summary>New draft</summary>
              <form action={saveCrmEmailDraft} className="ar-contact-form">
                {hidden}
                <label>
                  Subject
                  <input name="subject" required maxLength={200} />
                </label>
                <label>
                  Message
                  <textarea name="body" required rows={5} maxLength={8000} />
                </label>
                <button>Save draft</button>
              </form>
            </details>
          )}
        </section>
      </div>
    </main>
  );
}
