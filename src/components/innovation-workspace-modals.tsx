"use client";

import { useState, type ReactNode } from "react";
import SafeImage from "./safe-image";

type IdeaCard = {
  id: string;
  parentId?: string | null;
  x?: number;
  y?: number;
  title: string;
  body: string;
  category: string;
  status: string;
  platform: string;
  date: string;
  priority: string;
  objectType?: string;
  imageData?: string;
  votes?: string[];
  evaluation?: { impact: number; feasibility: number; novelty: number; inclusion: number };
};
type IdeaSnapshot = { id: string; name: string; createdAt: string; cards: IdeaCard[]; edges: { id: string; from: string; to: string; label: string }[] };
type CoachResult = { summary: string; insights: string[]; ideas: string[]; questions: string[]; experiments: string[]; risks: string[] };

type Props = {
  coachOpen: boolean;
  setCoachOpen: (open: boolean) => void;
  coachMode: string;
  setCoachMode: (mode: string) => void;
  coachPrompt: string;
  setCoachPrompt: (value: string) => void;
  coachBusy: boolean;
  coachProgress: string;
  coachError: string;
  coachResult: CoachResult | null;
  askInnovationCoach: () => void;
  addCoachSuggestion: (title: string, category: string) => void;
  compareOpen: boolean;
  setCompareOpen: (open: boolean) => void;
  cards: IdeaCard[];
  saveScore: (id: string, key: "impact" | "feasibility" | "novelty" | "inclusion", value: number) => void;
  snapshots: IdeaSnapshot[];
  mapHistoryOpen: boolean;
  setMapHistoryOpen: (open: boolean) => void;
  restoreSnapshot: (id: string) => void;
  presentationOpen: boolean;
  setPresentationOpen: (open: boolean) => void;
  presentationCards: IdeaCard[];
  presentationIndex: number;
  setPresentationIndex: (index: number) => void;
};

function Modal({ children, onClose, label, wide = false }: { children: ReactNode; onClose: () => void; label: string; wide?: boolean }) {
  return <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/55 p-4" role="dialog" aria-modal="true" aria-label={label}>
    <button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label={"Close " + label} />
    <div className={"relative max-h-[92vh] w-full overflow-auto rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl " + (wide ? "max-w-5xl" : "max-w-2xl")}>
      {children}
    </div>
  </div>;
}
function CloseButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50">Close</button>;
}
function Stars({ value }: { value: number }) {
  return <span className="text-xs tabular-nums text-slate-500">{value}/5</span>;
}

export default function InnovationWorkspaceModals(props: Props) {
  const {
    coachOpen, setCoachOpen, coachMode, setCoachMode, coachPrompt, setCoachPrompt,
    coachBusy, coachProgress, coachError, coachResult, askInnovationCoach, addCoachSuggestion,
    compareOpen, setCompareOpen, cards, saveScore, snapshots, mapHistoryOpen, setMapHistoryOpen,
    restoreSnapshot, presentationOpen, setPresentationOpen, presentationCards, presentationIndex, setPresentationIndex,
  } = props;
  const compareCards = cards.filter(card => card.objectType !== "frame" && card.objectType !== "text");
  const [compareSnapshotId, setCompareSnapshotId] = useState<string | null>(null);
  const comparisonSnapshot = snapshots.find(snapshot => snapshot.id === compareSnapshotId) || null;
  const liveById = new Map(cards.map(card => [card.id, card]));
  const snapById = new Map((comparisonSnapshot?.cards || []).map(card => [card.id, card]));
  const snapshotAdded = (comparisonSnapshot?.cards || []).filter(card => !liveById.has(card.id));
  const snapshotRemoved = cards.filter(card => !snapById.has(card.id));
  const snapshotChanged = (comparisonSnapshot?.cards || []).flatMap(saved => { const live = liveById.get(saved.id); if (!live) return []; const fields = (["title", "body", "category", "status", "priority", "parentId"] as const).filter(key => (live[key] ?? "") !== (saved[key] ?? "")); const moved = typeof saved.x === "number" && typeof saved.y === "number" && (live.x !== saved.x || live.y !== saved.y); return fields.length || moved ? [{ saved, live, fields, moved }] : []; });
  const presenting = presentationCards[presentationIndex];
  const average = (card: IdeaCard) => {
    const score = card.evaluation || { impact: 3, feasibility: 3, novelty: 3, inclusion: 3 };
    return ((score.impact + score.feasibility + score.novelty + score.inclusion) / 4).toFixed(1);
  };
  const suggestionGroup = (title: string, items: string[], category: string, icon: string) => items.length ? <section className="mt-4" key={title}>
    <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">{icon} {title}</h3>
    <div className="space-y-2">{items.map((item, index) => <div key={title + index} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
      <p className="min-w-0 flex-1 whitespace-pre-wrap text-sm leading-5 text-slate-700">{item}</p>
      <button type="button" onClick={() => addCoachSuggestion(item, category)} className="shrink-0 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-blue-700 hover:bg-blue-100">Add to map</button>
    </div>)}</div>
  </section> : null;

  return <>
    {coachOpen && <Modal onClose={() => setCoachOpen(false)} label="Innovation Coach" wide>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-widest text-violet-700">On-device language model</p>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">Innovation Coach</h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">Explore alternatives, surface risks, challenge assumptions, and develop experiments. The model runs in your browser after its model files load; suggestions are not verified facts or proof of novelty.</p>
        </div>
        <CloseButton onClick={() => setCoachOpen(false)} />
      </div>
      <div className="mt-5 grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
        <div>
          <label className="text-xs font-bold text-slate-600">THINKING MODE
            <select value={coachMode} onChange={e => setCoachMode(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white p-3 text-sm">
              <option value="expand">Expand possibilities</option>
              <option value="challenge">Challenge assumptions</option>
              <option value="alternatives">Find alternative paths</option>
              <option value="evaluate">Evaluate trade-offs</option>
            </select>
          </label>
          <div className="mt-3 rounded-xl bg-violet-50 p-3 text-xs leading-5 text-violet-900">
            <strong>Privacy note</strong>
            <p className="mt-1">The reasoning task runs in a Web Worker on this device. The public model/runtime files may need to download on first use.</p>
          </div>
        </div>
        <div>
          <label className="text-xs font-bold text-slate-600">IDEA, QUESTION, OR CHALLENGE
            <textarea value={coachPrompt} onChange={e => setCoachPrompt(e.target.value)} rows={4} placeholder="Describe what you want to explore. Leave blank to use the selected card or map name." className="mt-1 block w-full rounded-xl border border-slate-200 p-3 text-sm leading-5" />
          </label>
          <button type="button" onClick={askInnovationCoach} disabled={coachBusy} className="mt-3 rounded-xl bg-violet-700 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-wait disabled:opacity-50">{coachBusy ? "Thinking…" : "Generate possibilities locally"}</button>
          {coachBusy && <p className="mt-2 text-xs text-violet-700" aria-live="polite">{coachProgress || "Thinking through the challenge…"}</p>}
          {coachError && <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{coachError}</p>}
        </div>
      </div>
      {coachResult && <div className="mt-5 border-t border-slate-100 pt-4">
        <h3 className="text-lg font-extrabold text-slate-900">Coach response</h3>
        <p className="mt-2 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700">{coachResult.summary}</p>
        {suggestionGroup("Insights", coachResult.insights, "Insight", "◉")}
        {suggestionGroup("Alternative ideas", coachResult.ideas, "Idea", "✦")}
        {suggestionGroup("Questions for discussion", coachResult.questions, "Discussion", "?")}
        {suggestionGroup("Experiments and prototypes", coachResult.experiments, "Experiment", "⚗")}
        {suggestionGroup("Risks to examine", coachResult.risks, "Risk", "△")}
        <p className="mt-4 text-[10px] leading-4 text-slate-400">These are AI-generated suggestions from a small on-device model. It has no live web access in this workflow and cannot verify whether an idea is original, safe in every context, feasible, or supported by external evidence.</p>
      </div>}
    </Modal>}

    {compareOpen && <Modal onClose={() => setCompareOpen(false)} label="Compare ideas" wide>
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-widest text-blue-700">Decision support</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Compare possible solutions</h2><p className="mt-2 text-sm text-slate-600">Rate each possibility from 1 to 5 against consistent criteria. The average is a discussion aid, not a final verdict.</p></div><CloseButton onClick={() => setCompareOpen(false)} /></div>
      <div className="mt-5 overflow-auto rounded-xl border border-slate-200">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-3 py-3">Idea / solution</th><th className="px-3 py-3">Impact</th><th className="px-3 py-3">Feasibility</th><th className="px-3 py-3">Originality</th><th className="px-3 py-3">Inclusion</th><th className="px-3 py-3">Average</th></tr></thead>
          <tbody>{compareCards.map(card => { const scores = card.evaluation || { impact: 3, feasibility: 3, novelty: 3, inclusion: 3 }; return <tr key={card.id} className="border-t border-slate-100">
            <td className="max-w-[260px] px-3 py-3"><p className="font-bold text-slate-800">{card.title}</p><p className="mt-1 text-[10px] text-slate-400">{card.category} · {card.status}</p></td>
            {(["impact", "feasibility", "novelty", "inclusion"] as const).map(key => <td key={key} className="px-3 py-3"><select aria-label={key + " rating for " + card.title} value={scores[key]} onChange={e => saveScore(card.id, key, Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs">{[1,2,3,4,5].map(v => <option key={v} value={v}>{v} / 5</option>)}</select></td>)}
            <td className="px-3 py-3"><span className="font-extrabold text-blue-700">{average(card)}</span></td>
          </tr>; })}</tbody>
        </table>
      </div>
      {!compareCards.length && <p className="p-8 text-center text-sm text-slate-500">Add some idea or solution cards first.</p>}
    </Modal>}

    {mapHistoryOpen && <Modal onClose={() => setMapHistoryOpen(false)} label="Map history">
      <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-widest text-blue-700">Canvas recovery</p><h2 className="mt-1 text-2xl font-extrabold text-slate-900">Map snapshots</h2><p className="mt-2 text-sm text-slate-600">Snapshots store the map&apos;s structure and content. Images are kept from the current version when possible to avoid duplicating large files in history.</p></div><CloseButton onClick={() => setMapHistoryOpen(false)} /></div>
      <div className="mt-4 space-y-3">{[...snapshots].reverse().map(snapshot => <div key={snapshot.id} className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 p-3"><div className="min-w-0"><p className="font-bold text-slate-800">{snapshot.name}</p><p className="mt-1 text-[10px] text-slate-400">{new Date(snapshot.createdAt).toLocaleString()}</p><p className="mt-1 text-xs text-slate-500">{snapshot.cards.length} objects · {snapshot.edges.length} connections</p></div><div className="flex shrink-0 gap-2"><button type="button" onClick={() => setCompareSnapshotId(current => current === snapshot.id ? null : snapshot.id)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700">{compareSnapshotId === snapshot.id ? "Hide comparison" : "Compare"}</button><button type="button" onClick={() => restoreSnapshot(snapshot.id)} className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700">Restore</button></div></div>)}
        {!snapshots.length && <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No snapshots yet. Use “Save snapshot” before a major rearrangement or experiment.</p>}</div>
      {comparisonSnapshot && <div className="mt-4 rounded-2xl border border-blue-100 bg-blue-50/60 p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">Snapshot differences</h3><p className="mt-1 text-xs text-slate-600">Comparing “{comparisonSnapshot.name}” with the current map.</p></div><button onClick={() => setCompareSnapshotId(null)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold">Close comparison</button></div><div className="mt-3 grid gap-2 sm:grid-cols-3"><div className="rounded-xl bg-white p-3"><p className="text-[10px] font-bold uppercase text-emerald-700">In snapshot only</p><p className="mt-1 text-xl font-extrabold text-slate-900">{snapshotAdded.length}</p><p className="text-xs text-slate-500">objects absent now</p></div><div className="rounded-xl bg-white p-3"><p className="text-[10px] font-bold uppercase text-rose-700">Current only</p><p className="mt-1 text-xl font-extrabold text-slate-900">{snapshotRemoved.length}</p><p className="text-xs text-slate-500">objects added since</p></div><div className="rounded-xl bg-white p-3"><p className="text-[10px] font-bold uppercase text-blue-700">Changed / moved</p><p className="mt-1 text-xl font-extrabold text-slate-900">{snapshotChanged.length}</p><p className="text-xs text-slate-500">shared object IDs</p></div></div><div className="mt-3 space-y-2">{snapshotAdded.slice(0,12).map(card=><p key={"add"+card.id} className="rounded-lg bg-white px-3 py-2 text-xs text-emerald-800">＋ Present in snapshot: <strong>{card.title}</strong></p>)}{snapshotRemoved.slice(0,12).map(card=><p key={"remove"+card.id} className="rounded-lg bg-white px-3 py-2 text-xs text-rose-800">− Added after snapshot: <strong>{card.title}</strong></p>)}{snapshotChanged.slice(0,20).map(change=><div key={change.saved.id} className="rounded-lg bg-white px-3 py-2"><p className="text-xs font-bold text-slate-800">{change.live.title}</p><p className="mt-1 text-[10px] text-slate-500">{change.fields.length?("Changed: "+change.fields.join(", ")):""}{change.fields.length&&change.moved?" · ":""}{change.moved?"Position changed":""}</p>{change.fields.includes("title")&&<p className="mt-1 text-xs text-slate-600">Snapshot title: {change.saved.title}</p>}</div>)}{!snapshotAdded.length&&!snapshotRemoved.length&&!snapshotChanged.length&&<p className="rounded-lg bg-white p-4 text-center text-xs text-slate-500">No differences found across the fields checked.</p>}</div><p className="mt-3 text-[10px] text-slate-500">This compares object IDs, selected content and metadata, parent relationships, and positions. Image pixels and other internal fields are not deep-compared.</p></div>}
    </Modal>}

    {presentationOpen && <Modal onClose={() => setPresentationOpen(false)} label="Map presentation" wide>
      <div className="flex items-center justify-between gap-3"><div><p className="text-xs font-extrabold uppercase tracking-widest text-blue-700">Presentation mode</p><p className="mt-1 text-xs text-slate-500">{presentationCards.length ? presentationIndex + 1 : 0} of {presentationCards.length} objects</p></div><CloseButton onClick={() => setPresentationOpen(false)} /></div>
      {presenting ? <div className="mx-auto flex min-h-[48vh] max-w-3xl flex-col justify-center py-6">
        {presenting.imageData && <SafeImage src={presenting.imageData} alt={presenting.title} className="mb-5 max-h-[32vh] rounded-2xl border border-slate-200 object-contain" />}
        <p className="text-xs font-extrabold uppercase tracking-widest text-blue-700">{presenting.category} · {presenting.status}</p>
        <h2 className="mt-3 text-3xl font-extrabold leading-tight text-slate-900">{presenting.title}</h2>
        <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-slate-600">{presenting.body}</p>
        <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-500">{presenting.platform && <span className="rounded-full bg-slate-100 px-3 py-1.5">{presenting.platform}</span>}{presenting.date && <span className="rounded-full bg-slate-100 px-3 py-1.5">{presenting.date}</span>}<span className="rounded-full bg-slate-100 px-3 py-1.5">Priority: {presenting.priority}</span></div>
      </div> : <p className="p-10 text-center text-sm text-slate-500">There are no presentable objects on this map.</p>}
      <div className="flex items-center justify-between border-t border-slate-100 pt-4"><button type="button" disabled={presentationIndex <= 0} onClick={() => setPresentationIndex(Math.max(0, presentationIndex - 1))} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-bold disabled:opacity-40">← Previous</button><p className="text-xs text-slate-400">Canvas content only · editing controls hidden</p><button type="button" disabled={presentationIndex >= presentationCards.length - 1} onClick={() => setPresentationIndex(Math.min(presentationCards.length - 1, presentationIndex + 1))} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Next →</button></div>
    </Modal>}
  </>;
}
