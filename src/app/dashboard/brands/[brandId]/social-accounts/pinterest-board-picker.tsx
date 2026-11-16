"use client";

import { useState } from "react";

type Board = { id: string; name: string };
export default function PinterestBoardPicker({brandId,accountId}: {
  brandId:string; accountId:string;
}) {
  const [open,setOpen]=useState(false);
  const [boards,setBoards]=useState<Board[]>([]);
  const [bookmark,setBookmark]=useState<string|null>(null);
  const [selectedId,setSelectedId]=useState("");
  const [savedBoard,setSavedBoard]=useState<Board|null>(null);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  async function load(nextCursor:string|null=null) {
    setLoading(true);setError("");
    try {
      const url=new URL("/api/social/pinterest/boards",window.location.origin);
      url.searchParams.set("brandId",brandId);
      url.searchParams.set("accountId",accountId);
      if(nextCursor)url.searchParams.set("bookmark",nextCursor);
      const response=await fetch(url,{cache:"no-store"});
      const data=await response.json() as {boards?:Board[];bookmark?:string|null;selected?:Board|null;error?:string};
      if(!response.ok)throw new Error(data.error||"Unable to load your Pinterest boards.");
      setBoards(current=>nextCursor ? [...current,...(data.boards||[])] : (data.boards||[]));
      setBookmark(data.bookmark||null);
      if(!nextCursor){
        setSavedBoard(data.selected||null);
        setSelectedId(data.selected?.id||"");
      }
    }catch(e){setError(e instanceof Error?e.message:"Unable to load boards.");}
    finally{setLoading(false);}
  }
  function toggle(){
    if(open){setOpen(false);return;}
    setOpen(true);void load();
  }
  async function save(){
    if(!selectedId||saving)return;
    setSaving(true);setError("");
    try{
      const response=await fetch("/api/social/pinterest/boards",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({brandId,accountId,boardId:selectedId}),
      });
      const data=await response.json() as {ok?:boolean;board?:Board;error?:string};
      if(!response.ok||!data.ok||!data.board)throw new Error(data.error||"Unable to save board.");
      setSavedBoard(data.board);
      setOpen(false);
    }catch(e){setError(e instanceof Error?e.message:"Unable to save board.");}
    finally{setSaving(false);}
  }
  return <div className="mt-3 rounded-xl border border-rose-300/15 bg-rose-300/[0.04] p-3 text-xs text-white/75">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="font-semibold text-white/90">Pinterest board: {savedBoard?.name||"Not selected"}</span>
      <button type="button" onClick={toggle}
        className="rounded-lg border border-white/15 bg-white/[0.08] px-3 py-2 font-semibold text-white">
        {open?"Close":"Choose board"}
      </button>
    </div>
    {!savedBoard&&<p className="mt-2 text-amber-200">Choose a board before scheduling or publishing a Pin.</p>}
    {open&&<div className="mt-3 space-y-2">
      <label htmlFor={"pin-board-"+accountId} className="block font-semibold">Destination board</label>
      <select id={"pin-board-"+accountId} value={selectedId} onChange={event=>setSelectedId(event.target.value)}
        className="w-full rounded-lg border border-white/15 bg-[#1c2030] px-3 py-2 text-white">
        <option value="">Select a Pinterest board</option>
        {savedBoard&&!boards.some(board=>board.id===savedBoard.id)&&<option value={savedBoard.id}>{savedBoard.name}</option>}
        {boards.map(board=><option key={board.id} value={board.id}>{board.name}</option>)}
      </select>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={saving||loading||!selectedId} onClick={()=>void save()}
          className="rounded-lg bg-white px-3 py-2 font-bold text-slate-950 disabled:opacity-50">
          {saving?"Saving…":"Save board"}
        </button>
        {bookmark&&<button type="button" disabled={loading} onClick={()=>void load(bookmark)}
          className="rounded-lg border border-white/15 px-3 py-2 disabled:opacity-50">
          {loading?"Loading…":"Load more boards"}
        </button>}
      </div>
      {loading&&<p role="status">Loading boards…</p>}
    </div>}
    {error&&<p role="alert" className="mt-2 text-rose-200">{error}</p>}
  </div>;
}
