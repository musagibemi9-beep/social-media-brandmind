import Link from "next/link";
import { redirect } from "next/navigation";
import AppIcon from "@/components/app-icon";
import { createClient } from "@/lib/supabase/server";
import { listMyWorkspacesAndBrands } from "@/lib/workspaces/workspace-service";
import { upsertUserPreferences } from "@/lib/workspaces/preferences-service";
import {
  AUTOMATION_LEVELS,
  BUSINESS_CATEGORIES,
  EXPERIENCE_LEVELS,
  ONBOARDING_STEPS,
  PREFERRED_WORKFLOWS,
  PROFILE_CHALLENGES,
  PROFILE_CHANNELS,
  PROFILE_COUNTS,
  PROFILE_GOALS,
  PROFILE_ROLES,
  PROFILE_TOOLS,
  extendedProfilePreferences,
  firstRunStep,
  profileGoals,
  profilePreferences,
} from "@/lib/workspaces/experience-profile";

const validSegment = (value: unknown): value is "personal" | "business" =>
  value === "personal" || value === "business";
const preferenceSteps = ONBOARDING_STEPS;
type PreferenceStep = (typeof preferenceSteps)[number];
const stepOf = (v: unknown): PreferenceStep | null => preferenceSteps.find((step) => step === v) ?? null;
const settingsUrl = "/dashboard/settings?view=preferences";
const setupUrl = (step: string, edit = false) =>
  "/dashboard/onboarding?step=" + step + (edit ? "&mode=edit" : "");

async function chooseSegment(form: FormData) {
  "use server";
  const edit = form.get("mode") === "edit";
  const segment = form.get("segment");
  if (!validSegment(segment)) redirect(setupUrl("account", edit) + "&error=1");
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getUser();
  if (!session.user) redirect("/login?next=%2Fdashboard%2Fonboarding");
  const existing = (await listMyWorkspacesAndBrands()).some((w) => w.brands.some((b) => b.status !== "archived"));
  const { error } = await supabase.auth.updateUser({
    data: {
      arstar_onboarding_segment: segment,
      ...(!edit && !existing ? { arstar_onboarding_step: "role", arstar_onboarding_complete: false } : {}),
    },
  });
  if (error) redirect(setupUrl("account", edit) + "&error=1");
  redirect(edit || existing ? settingsUrl : setupUrl("role"));
}

async function saveStep(form: FormData) {
  "use server";
  const edit = form.get("mode") === "edit";
  const step = stepOf(form.get("step"));
  if (!step) redirect(setupUrl("role"));
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getUser();
  if (!session.user) redirect("/login");
  const existing = (await listMyWorkspacesAndBrands()).some((w) => w.brands.some((b) => b.status !== "archived"));
  if (!existing && !validSegment(session.user.user_metadata.arstar_onboarding_segment)) redirect(setupUrl("account"));
  const values = profilePreferences(form);
  const ext = extendedProfilePreferences(form);
  const patch =
    step === "role"
      ? { arstar_profile_role: values.arstar_profile_role }
      : step === "tools"
        ? { arstar_profile_tools: values.arstar_profile_tools }
        : step === "count"
          ? { arstar_profile_count: values.arstar_profile_count }
          : step === "channels"
            ? { arstar_profile_channels: values.arstar_profile_channels }
            : step === "goals"
              ? { arstar_profile_goals: profileGoals(form.getAll("goals")) }
              : ext;
  const next = preferenceSteps[preferenceSteps.indexOf(step) + 1];
  const progress = !edit && !existing ? { arstar_onboarding_step: next ?? null, arstar_onboarding_complete: !next } : {};
  const { error } = await supabase.auth.updateUser({ data: { ...patch, ...progress } });
  if (error) redirect(setupUrl(step, edit) + "&error=1");
  try {
    const p = patch as Record<string, unknown>;
    await upsertUserPreferences(session.user.id, {
      ...(p.arstar_profile_role !== undefined ? { role: typeof p.arstar_profile_role === "string" ? p.arstar_profile_role : null } : {}),
      ...(p.arstar_profile_tools !== undefined ? { existingTools: Array.isArray(p.arstar_profile_tools) ? p.arstar_profile_tools as string[] : [] } : {}),
      ...(p.arstar_profile_channels !== undefined ? { targetPlatforms: Array.isArray(p.arstar_profile_channels) ? p.arstar_profile_channels as string[] : [] } : {}),
      ...(p.arstar_profile_goals !== undefined ? { objectives: Array.isArray(p.arstar_profile_goals) ? p.arstar_profile_goals as string[] : [] } : {}),
      ...(p.arstar_business_category !== undefined ? { businessCategory: typeof p.arstar_business_category === "string" ? p.arstar_business_category : null } : {}),
      ...(p.arstar_experience_level !== undefined ? { experienceLevel: typeof p.arstar_experience_level === "string" ? p.arstar_experience_level : null } : {}),
      ...(p.arstar_preferred_workflows !== undefined ? { preferredWorkflows: Array.isArray(p.arstar_preferred_workflows) ? p.arstar_preferred_workflows as string[] : [] } : {}),
      ...(p.arstar_current_challenges !== undefined ? { challenges: Array.isArray(p.arstar_current_challenges) ? p.arstar_current_challenges as string[] : [] } : {}),
      ...(p.arstar_automation_level !== undefined ? { automationPreference: typeof p.arstar_automation_level === "string" ? p.arstar_automation_level : null } : {}),
    });
  } catch {
    // Non-blocking DB preference sync on onboarding step save.
  }
  redirect(edit ? settingsUrl : next ? setupUrl(next) : existing ? settingsUrl : "/dashboard");
}

async function skipSetup(form: FormData) {
  "use server";
  const step = stepOf(form.get("step"));
  if (!step) redirect(setupUrl("role"));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const existing = (await listMyWorkspacesAndBrands()).some((w) => w.brands.some((b) => b.status !== "archived"));
  if (existing) redirect(settingsUrl);
  if (!validSegment(user.user_metadata.arstar_onboarding_segment)) redirect(setupUrl("account"));
  const skipAll = form.get("skip") === "remaining";
  const next = skipAll ? null : preferenceSteps[preferenceSteps.indexOf(step) + 1] ?? null;
  const skippedPrev = Array.isArray(user.user_metadata.arstar_onboarding_skipped_steps)
    ? (user.user_metadata.arstar_onboarding_skipped_steps as string[])
    : [];
  const addedSkips = skipAll ? preferenceSteps.slice(preferenceSteps.indexOf(step)) : [step];
  const mergedSkips = [...new Set([...skippedPrev, ...addedSkips])];
  const { error } = await supabase.auth.updateUser({
    data: {
      arstar_onboarding_step: next,
      arstar_onboarding_complete: !next,
      arstar_onboarding_skipped_steps: mergedSkips,
    },
  });
  if (error) redirect(setupUrl(step) + "&error=1");
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    await createAdminClient()
      .from("arstar_user_preferences")
      .upsert(
        {
          user_id: user.id,
          onboarding_skipped_steps: mergedSkips,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
  } catch {
    // Non-blocking skipped step persistence
  }
  const fastTrack = form.get("fastTrackGoal");
  if (fastTrack === "brand") redirect("/dashboard/brands?setup=1");
  if (fastTrack === "create") redirect("/dashboard/create");
  if (fastTrack === "insights") redirect("/dashboard/analytics");
  redirect(next ? setupUrl(next) : "/dashboard");
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{ step?: string; mode?: string; error?: string }>;
}) {
  const params = await searchParams;
  const edit = params.mode === "edit";
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login?next=%2Fdashboard%2Fonboarding");
  const meta = data.user.user_metadata;
  const current = meta.arstar_onboarding_segment;
  const existing = (await listMyWorkspacesAndBrands()).some((w) => w.brands.some((b) => b.status !== "archived"));
  const exit = edit || existing ? settingsUrl : "/dashboard";
  const resume = firstRunStep(meta, existing);
  if (!edit && !existing && !resume) redirect("/dashboard");
  if (params.step === "plan") {
    redirect(existing ? "/dashboard/plans#extensions" : validSegment(current) ? setupUrl("role") : setupUrl("account"));
  }
  const requested = stepOf(params.step === "preferences" ? "role" : params.step);
  if (requested && !existing && !validSegment(current)) redirect(setupUrl("account"));
  const step =
    requested ??
    (params.mode === "account" || params.step === "account" || existing
      ? "account"
      : params.step === "welcome" || !validSegment(current)
        ? "welcome"
        : stepOf(resume) ?? "role");
  const active = preferenceSteps.indexOf(step as PreferenceStep);
  const chosenTools = Array.isArray(meta.arstar_profile_tools) ? meta.arstar_profile_tools : [];
  const chosenChannels = Array.isArray(meta.arstar_profile_channels) ? meta.arstar_profile_channels : [];
  const chosenGoals = profileGoals(meta.arstar_profile_goals);
  const chosenChallenges = Array.isArray(meta.arstar_current_challenges) ? meta.arstar_current_challenges : [];
  const chosenWorkflows = Array.isArray(meta.arstar_preferred_workflows) ? meta.arstar_preferred_workflows : [];
  const next = active >= 0 ? preferenceSteps[active + 1] : undefined;
  const back = edit ? exit : active > 0 ? setupUrl(preferenceSteps[active - 1]) : setupUrl("account");
  const titles: Record<PreferenceStep, string> = {
    role: "How would you describe yourself?",
    tools: "Which tools do you already use?",
    count: "How many social accounts do you manage?",
    channels: "Which channels matter to you?",
    goals: "What would you like to achieve?",
    workflow: "Customize your workflow preferences",
  };

  return (
    <div className="ar-onboarding-stage">
      {step === "welcome" ? (
        <section className="ar-onboarding-preferences ar-onboarding-welcome">
          <header>
            <span className="ar-onboarding-wordmark">ARSTARCOM</span>
            <h1>Welcome to ARSTARCOM</h1>
            <p>Create, connect and grow. Choose your account type, then personalize your experience.</p>
          </header>
          <div className="ar-preference-actions">
            <Link className="ar-onboarding-primary inline-flex items-center gap-2" href={setupUrl("account")}>
              Get started <AppIcon name="arrow-right" size={15} />
            </Link>
            <p>Free to start. No payment card or social account required.</p>
          </div>
        </section>
      ) : step === "account" ? (
        <section className="ar-onboarding-preferences">
          <header>
            <span className="ar-onboarding-wordmark">Account type</span>
            <h1>Who are you managing?</h1>
            <p>{existing ? "Update your account preference." : "Start free. No payment or channel connection required."}</p>
          </header>
          {params.error && <p role="alert">Your choice could not be saved. Try again.</p>}
          <form action={chooseSegment}>
            <input type="hidden" name="mode" value={edit ? "edit" : "setup"} />
            <fieldset>
              <legend className="sr-only">Account type</legend>
              <div className="ar-preference-grid">
                {(
                  [
                    { key: "personal", title: "Personal", description: "Your own profile and audience.", icon: "user-round" },
                    { key: "business", title: "Business", description: "A company, organisation or client brands.", icon: "users" },
                  ] as const
                ).map((item) => (
                  <label key={item.key}>
                    <input type="radio" required name="segment" value={item.key} defaultChecked={current === item.key} />
                    <span>
                      <strong className="inline-flex items-center gap-1.5">
                        <AppIcon name={item.icon} size={15} />
                        {item.title}
                      </strong>
                      <small className="block">{item.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="ar-preference-actions">
              <button type="submit" className="inline-flex items-center gap-1.5">
                {edit || existing ? "Save" : "Continue"} <AppIcon name="arrow-right" size={14} />
              </button>
              <Link href={edit || existing ? exit : setupUrl("welcome")} className="inline-flex items-center gap-1.5">
                <AppIcon name="arrow-left" size={14} /> {edit || existing ? "Cancel" : "Back"}
              </Link>
            </div>
          </form>
        </section>
      ) : (
        <section className="ar-onboarding-preferences">
          <nav hidden={edit} className="ar-onboarding-progress" aria-label="Optional setup progress">
            {preferenceSteps.map((item, i) => (
              <span key={item} aria-current={item === step ? "step" : undefined} data-complete={i < active}>
                {i + 1}
              </span>
            ))}
            <small>
              Step {active + 1} of {preferenceSteps.length}
            </small>
          </nav>
          <header>
            <h1>{titles[step]}</h1>
            <p>Optional. Skip anytime, jump straight to your first result, or update later in Settings.</p>
          </header>
          {!edit && !existing && (
            <form action={skipSetup} className="mb-4 rounded-xl border border-[#D4A63A] bg-amber-50/70 p-3 text-xs">
              <input type="hidden" name="step" value={step} />
              <input type="hidden" name="skip" value="remaining" />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-slate-900">
                  Fast-track: skip optional questions and launch your first workflow right away.
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="submit"
                    name="fastTrackGoal"
                    value="brand"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg bg-[#0F52BA] px-3 py-1.5 font-semibold text-white"
                  >
                    Create first brand <AppIcon name="arrow-right" size={12} />
                  </button>
                  <button
                    type="submit"
                    name="fastTrackGoal"
                    value="create"
                    className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-800"
                  >
                    Open Create Studio
                  </button>
                </div>
              </div>
            </form>
          )}
          {params.error && <p role="alert">Preferences could not be saved. Try again or skip.</p>}
          <form action={saveStep}>
            <input type="hidden" name="mode" value={edit ? "edit" : "setup"} />
            <input type="hidden" name="step" value={step} />
            {step === "role" && (
              <fieldset>
                <legend className="sr-only">Professional role</legend>
                <div className="ar-preference-grid">
                  {PROFILE_ROLES.map((item) => (
                    <label key={item.key}>
                      <input type="radio" name="role" value={item.key} defaultChecked={meta.arstar_profile_role === item.key} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {step === "tools" && (
              <fieldset>
                <legend className="sr-only">Existing tools</legend>
                <div className="ar-preference-grid">
                  {PROFILE_TOOLS.map((item) => (
                    <label key={item.key}>
                      <input type="checkbox" name="tools" value={item.key} defaultChecked={chosenTools.includes(item.key)} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {step === "count" && (
              <fieldset>
                <legend className="sr-only">Social account count</legend>
                <div className="ar-preference-grid">
                  {PROFILE_COUNTS.map((item) => (
                    <label key={item}>
                      <input type="radio" name="count" value={item} defaultChecked={meta.arstar_profile_count === item} />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {step === "channels" && (
              <fieldset>
                <legend className="sr-only">Priority channels</legend>
                <div className="ar-preference-grid">
                  {PROFILE_CHANNELS.map((item) => (
                    <label key={item}>
                      <input type="checkbox" name="channels" value={item} defaultChecked={chosenChannels.includes(item)} />
                      <span>{item}</span>
                    </label>
                  ))}
                </div>
                <p>Preferences only. Channels remain optional until you choose to connect.</p>
              </fieldset>
            )}
            {step === "goals" && (
              <fieldset>
                <legend className="sr-only">Your objectives</legend>
                <div className="ar-preference-grid">
                  {PROFILE_GOALS.map((item) => (
                    <label key={item.key}>
                      <input type="checkbox" name="goals" value={item.key} defaultChecked={chosenGoals.includes(item.key)} />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>
                <p>Choose what matters to you; change anytime in Settings.</p>
              </fieldset>
            )}
            {step === "workflow" && (
              <div className="space-y-4">
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold">Business category (optional)</legend>
                  <div className="ar-preference-grid">
                    {BUSINESS_CATEGORIES.map((item) => (
                      <label key={item.key}>
                        <input type="radio" name="businessCategory" value={item.key} defaultChecked={meta.arstar_business_category === item.key} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold">Current challenges</legend>
                  <div className="ar-preference-grid">
                    {PROFILE_CHALLENGES.map((item) => (
                      <label key={item.key}>
                        <input type="checkbox" name="challenges" value={item.key} defaultChecked={chosenChallenges.includes(item.key)} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold">Preferred workflows</legend>
                  <div className="ar-preference-grid">
                    {PREFERRED_WORKFLOWS.map((item) => (
                      <label key={item.key}>
                        <input type="checkbox" name="workflows" value={item.key} defaultChecked={chosenWorkflows.includes(item.key)} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold">Automation comfort</legend>
                  <div className="ar-preference-grid">
                    {AUTOMATION_LEVELS.map((item) => (
                      <label key={item.key}>
                        <input type="radio" name="automationLevel" value={item.key} defaultChecked={meta.arstar_automation_level === item.key} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <fieldset>
                  <legend className="mb-2 text-xs font-semibold">Experience level</legend>
                  <div className="ar-preference-grid">
                    {EXPERIENCE_LEVELS.map((item) => (
                      <label key={item.key}>
                        <input type="radio" name="experienceLevel" value={item.key} defaultChecked={meta.arstar_experience_level === item.key} />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}
            <div className="ar-preference-actions">
              <button type="submit" className="inline-flex items-center gap-1.5">
                {edit ? "Save" : next ? "Continue" : "Finish"} <AppIcon name="arrow-right" size={14} />
              </button>
              {edit ? (
                <Link href={exit}>Cancel</Link>
              ) : (
                <>
                  <Link href={back} className="inline-flex items-center gap-1.5">
                    <AppIcon name="arrow-left" size={14} /> Back
                  </Link>
                  {existing ? (
                    <Link href={exit}>Exit</Link>
                  ) : (
                    <>
                      {next && (
                        <button type="submit" formAction={skipSetup} name="skip" value="step" className="ar-onboarding-skip">
                          Skip step
                        </button>
                      )}
                      <button type="submit" formAction={skipSetup} name="skip" value="remaining" className="ar-onboarding-skip">
                        Skip setup
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
