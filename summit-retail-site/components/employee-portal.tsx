"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Bell, Check, CheckCheck, CircleCheck, Clock3, Inbox, LoaderCircle, MapPin, Search, ShieldCheck, Sparkles, Store, X } from "lucide-react";
import { LinkedText, PolicySourceNote } from './ui';
import type { Announcement, Bootstrap, Receipt } from "@/lib/types";
import PolicyChat from "./policy-chat";
import { confirmationRequired } from '@/lib/announcement-status';

type Props = { data: Bootstrap; onRefresh: () => Promise<void>; onNotify: (message: string) => void; readOnly?: boolean };
type Filter = "all" | "action" | "updates";
const priorityOrder = { critical: 0, important: 1, routine: 2 };
function time(value: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value)); }
function day(value: string) { return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(new Date(value)); }

export default function EmployeePortal({ data, onRefresh, onNotify, readOnly = false }: Props) {
  const employee = data.employees.find((person) => person.id === data.session.employeeId);
  const store = data.stores.find((location) => location.id === employee?.storeId);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [acknowledging, setAcknowledging] = useState(false);
  const [readSuccess, setReadSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState("");
  const [savedReceipts, setSavedReceipts] = useState<Record<string, Receipt>>({});
  const [assistantOpen, setAssistantOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const viewVersion = useRef(0);
  const policyArea = useRef<HTMLDivElement>(null);
  const ownReceipts = useMemo(() => {
    const receipts = new Map(data.receipts.filter(item => item.employeeId === data.session.employeeId).map(item => [item.announcementId, item]));
    for (const saved of Object.values(savedReceipts)) {
      if (saved.employeeId !== data.session.employeeId) continue;
      const latest = receipts.get(saved.announcementId);
      receipts.set(saved.announcementId, { ...saved, readAt: latest?.readAt || saved.readAt, acknowledgedAt: latest?.acknowledgedAt || saved.acknowledgedAt });
    }
    return receipts;
  }, [data.receipts, data.session.employeeId, savedReceipts]);
  const announcements = useMemo(() => data.announcements.filter(item => data.session.role === "manager" || item.recipientIds.includes(data.session.employeeId)).sort((a, b) => {
    const order = (item: Announcement) => confirmationRequired(item, employee, data.employees) && !ownReceipts.get(item.id)?.acknowledgedAt ? 0 : !ownReceipts.get(item.id)?.readAt ? 1 : 2;
    return order(a) - order(b) || priorityOrder[a.priority] - priorityOrder[b.priority] || b.createdAt.localeCompare(a.createdAt);
  }), [data.announcements, data.session.employeeId, ownReceipts, employee, data.employees, data.session.role]);
  const pending = announcements.filter((item) => confirmationRequired(item, employee, data.employees) && !ownReceipts.get(item.id)?.acknowledgedAt);
  const unread = announcements.filter((item) => !ownReceipts.get(item.id)?.readAt);
  const completed = announcements.filter((item) => confirmationRequired(item, employee, data.employees) && ownReceipts.get(item.id)?.acknowledgedAt);
  const actionTotal = pending.length + completed.length;
  const filtered = announcements.filter((item) => (filter === "all" || (filter === "action" ? confirmationRequired(item, employee, data.employees) && !ownReceipts.get(item.id)?.acknowledgedAt : !confirmationRequired(item, employee, data.employees))) && `${item.title} ${item.body} ${item.category} ${data.topics?.find(topic => topic.id === item.topicId)?.name || ""}`.toLowerCase().includes(search.toLowerCase()));
  const selected = announcements.find((item) => item.id === selectedId);
  const selectedReceipt = selectedId ? ownReceipts.get(selectedId) : null;
  const selectedRequiresConfirmation = selected ? confirmationRequired(selected, employee, data.employees) : false;
  const topics = data.topics ?? [];
  const onlyTopic = topics.length === 1 ? topics[0] : undefined;
  const selectedTopic = selected ? topics.find(topic => topic.id === selected.topicId) || (!selected.topicId && selected.id === "ann-scheduling" ? topics.find(topic => topic.kind === "scheduling") : undefined) : undefined;

  const close = useCallback(() => { viewVersion.current += 1; dialog.current?.close(); setSelectedId(null); setAssistantOpen(false); setActionError(""); setReading(false); setAcknowledging(false); }, []);
  useEffect(() => { if (employee?.accessRole === 'manager' && filter === 'action' && !pending.length) setFilter('all'); }, [employee?.accessRole, filter, pending.length]);
  useEffect(() => { viewVersion.current += 1; setSelectedId(null); setAssistantOpen(false); setReadSuccess(null); setSavedReceipts({}); setActionError(""); setReading(false); setAcknowledging(false); }, [data.session.employeeId, readOnly]);
  useEffect(() => { if (selectedId && !selected) close(); }, [selectedId, selected, close]);
  useEffect(() => {
    if (!selectedId) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.showModal();
    return () => { document.body.style.overflow = previous; };
  }, [selectedId]);

  async function markRead(item: Announcement) {
    if (readOnly) return;
    const version = viewVersion.current;
    setReading(true);
    setActionError("");
    try {
      const response = await fetch("/api/receipts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ announcementId: item.id, action: "read" }) });
      const result = await response.json() as Receipt & { error?: string };
      if (!response.ok) throw new Error(result.error || "We couldn’t record that you viewed this update.");
      if (version !== viewVersion.current) return;
      setReadSuccess(item.id);
      setSavedReceipts(previous => ({ ...previous, [item.id]: result as Receipt }));
      await onRefresh();
    } catch (cause) {
      if (version === viewVersion.current) setActionError(cause instanceof Error ? cause.message : "We couldn’t save your read receipt. Please retry.");
    } finally { if (version === viewVersion.current) setReading(false); }
  }

  function open(item: Announcement) {
    viewVersion.current += 1;
    setActionError(""); setReadSuccess(null); setAssistantOpen(false); setReading(false); setAcknowledging(false); setSelectedId(item.id);
    if (!readOnly && !ownReceipts.get(item.id)?.readAt) void markRead(item);
  }

  async function acknowledge() {
    if (readOnly || !selected || !selectedRequiresConfirmation || acknowledging || (!selectedReceipt?.readAt && readSuccess !== selected.id)) return;
    const version = viewVersion.current;
    setAcknowledging(true); setActionError("");
    try {
      const response = await fetch("/api/receipts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ announcementId: selected.id, action: "acknowledge" }) });
      const result = await response.json() as Receipt & { error?: string };
      if (!response.ok) throw new Error(result.error || "We couldn’t save your acknowledgment. Please try again.");
      if (version !== viewVersion.current) return;
      setSavedReceipts(previous => ({ ...previous, [selected.id]: result as Receipt }));
      await onRefresh();
      if (version === viewVersion.current) onNotify("Acknowledgment saved. Your manager can see your confirmation.");
    } catch (cause) { if (version === viewVersion.current) setActionError(cause instanceof Error ? cause.message : "We couldn’t save your acknowledgment. Please try again."); }
    finally { if (version === viewVersion.current) setAcknowledging(false); }
  }

  return <div className="employee-portal mx-auto max-w-[900px] pb-8">
    <div className="mb-5 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.8px] text-[#27272b] dark:text-[#e7eafb] sm:text-[34px]">Hi, {employee?.name.split(" ")[0] || "there"}</h1>
        <p className="mt-1.5 text-xs leading-5 text-[#717276] dark:text-[#b5b6b9]">{store?.name || "Your store"}<span className="mx-1.5" aria-hidden="true">·</span>{employee?.role || "Team member"}</p>
      </div>
    </div>

    <div className="mb-5 grid grid-cols-3 gap-2.5 sm:gap-4"><div className="rounded-xl border border-[#e5e6ea] dark:border-[#28292b] bg-white dark:bg-[#0d0e10] p-3 sm:p-5"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-[11px] font-medium text-[#808185] dark:text-[#b5b6b9] sm:text-xs">Your updates</span><Bell size={15} className="text-[#949499] dark:text-[#b5b6b9]" /></div><div className="flex items-baseline gap-2"><strong className="text-[25px] font-semibold leading-none text-[#2d3159] dark:text-[#e7eafb]">{announcements.length}</strong></div></div><div className="rounded-xl border border-[#e5e6ea] dark:border-[#28292b] bg-[#f4f6ff] dark:bg-[#19191b] p-3 sm:p-5"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-[11px] font-medium text-[#7179ac] dark:text-[#b5b6b9] sm:text-xs">{employee?.accessRole === "manager" && !pending.length ? "Read" : "To confirm"}</span><CheckCheck size={15} className="text-[#7882e2] dark:text-[#ddc88e]" /></div><div className="flex items-baseline gap-2"><strong className="text-[25px] font-semibold leading-none text-[#3d4280] dark:text-[#e7eafb]">{employee?.accessRole === "manager" && !pending.length ? announcements.length - unread.length : pending.length}</strong></div></div><div className="rounded-xl border border-[#e5e6ea] dark:border-[#28292b] bg-white dark:bg-[#0d0e10] p-3 sm:p-5"><div className="mb-2 flex items-center justify-between gap-2"><span className="text-[11px] font-medium text-[#808185] dark:text-[#b5b6b9] sm:text-xs">Unread</span><Inbox size={15} className="text-[#949499] dark:text-[#b5b6b9]" /></div><div className="flex items-baseline gap-2"><strong className="text-[25px] font-semibold leading-none text-[#2d3159] dark:text-[#e7eafb]">{unread.length}</strong></div></div></div>

    <div className="grid items-start gap-6"><div className="min-w-0">
      <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-lg font-semibold tracking-[-0.4px] text-[#2f335b] dark:text-[#e7eafb]">Your updates</h2><span className="text-xs text-[#75767a] dark:text-[#b5b6b9]" role="status">{filtered.length}{filtered.length !== announcements.length ? " of " + announcements.length : ""} updates</span></div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-1 rounded-lg border border-[#e5e6ea] dark:border-[#28292b] bg-[#eff0f5] dark:bg-[#000000] p-1" role="group" aria-label="Filter announcements">{([{ id: "all", label: "All updates" }, { id: "action", label: "Action needed" }, { id: "updates", label: "Just for info" }] as const).filter(item => item.id !== "action" || employee?.accessRole === "employee" || pending.length > 0).map((item) => <button key={item.id} type="button" onClick={() => setFilter(item.id)} aria-pressed={filter === item.id} className={`min-h-11 rounded-md px-2.5 py-2 text-xs font-medium transition ${filter === item.id ? "bg-white dark:bg-[#0d0e10] text-[#373c6e] dark:text-[#e7eafb] shadow-sm" : "text-[#87888c] dark:text-[#b5b6b9] hover:text-[#373c6e] dark:hover:text-[#a8b3ff]"}`}>{item.label}{item.id === "action" && pending.length > 0 && <span className="ml-1.5 rounded bg-[#e8ecff] dark:bg-[#1b1e3f] px-1.5 py-0.5 text-[10px] text-[#6067c6] dark:text-[#ddc88e]">{pending.length}</span>}</button>)}</div><label className="relative min-w-36 flex-1 sm:max-w-[185px]"><span className="sr-only">Search your announcements</span><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9a9b9f] dark:text-[#b5b6b9]" size={14} /><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find an update…" className="min-h-11 w-full rounded-lg border border-[#e4e4e9] dark:border-[#28292b] bg-white dark:bg-[#0d0e10] py-2.5 pl-9 pr-3 text-xs text-[#474c76] dark:text-[#e7eafb] outline-none transition placeholder:text-[#a2a3a7] dark:placeholder:text-[#9e9fa2] focus:border-[#95a0ec] dark:focus:border-[#a8b3ff]" /></label></div>
      <div className="space-y-4">{filtered.length === 0 ? <div className="rounded-2xl border border-dashed border-[#dcdde1] dark:border-[#28292b] bg-white dark:bg-[#0d0e10] px-6 py-16 text-center"><span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-[#f3f4f8] dark:bg-[#19191b] text-[#7a83c1] dark:text-[#b5b6b9]"><Inbox size={23} /></span><h3 className="font-semibold text-[#3f4577] dark:text-[#e7eafb]">{search ? "No matching updates" : filter === "action" ? "You’re all caught up" : "Nothing here just yet"}</h3><p className="mt-2 text-sm text-[#8a8b8f] dark:text-[#b5b6b9]">{search ? "Try a different word or clear your search." : filter === "action" ? "All your required confirmations are complete." : "Your relevant updates will appear here."}</p>{(search || filter !== "all") && <button type="button" onClick={() => { setSearch(""); setFilter("all"); }} className="mt-5 min-h-11 text-xs font-semibold text-[#575cce] dark:text-[#a8b3ff]">Show all updates <ArrowRight size={12} className="inline" /></button>}</div> : filtered.map((item) => {
        const receipt = ownReceipts.get(item.id); const requiresConfirmation = confirmationRequired(item, employee, data.employees); const acknowledged = requiresConfirmation && !!receipt?.acknowledgedAt; const isUnread = !receipt?.readAt; const critical = item.priority === "critical";
        const author = data.employees.find((person) => person.id === item.authorId);
        return <article key={item.id} data-unread={isUnread} className={`update-card overflow-hidden rounded-xl border bg-white dark:bg-[#0d0e10] transition hover:border-[#b1bbf4] dark:hover:border-[#6169a6] hover:shadow-[0_5px_20px_rgba(39,42,94,0.04)] ${requiresConfirmation && !acknowledged ? "border-[#e0e1e5] dark:border-[#28292b]" : "border-[#e5e6ea] dark:border-[#28292b]"}`}>
          {requiresConfirmation && !acknowledged && <div className="flex items-center justify-between gap-2 border-b border-[#e5e9ff] dark:border-[#28292b] bg-[#f3f5ff] dark:bg-[#1b1c1e] px-5 py-2.5"><span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-[#646dcf] dark:text-[#ddc88e]"><ShieldCheck size={12} /> Confirmation required</span>{item.dueAt && <span className="text-[10px] text-[#626baf] dark:text-[#ddc88e]">Confirm by {day(item.dueAt)}</span>}</div>}
          <div className="p-5 sm:p-6"><div className="mb-3 flex flex-wrap items-center gap-2"><span className={`rounded-md px-2 py-1 text-[10px] font-semibold ${critical ? "bg-[#fff1eb] dark:bg-[#271610] text-[#bd7959] dark:text-[#f1b9a0]" : item.priority === "important" ? "bg-[#eff1fb] dark:bg-[#121c2e] text-[#7882aa] dark:text-[#b3c9ee]" : "bg-[#f1f2f6] dark:bg-[#171940] text-[#7c84b8] dark:text-[#b2bcfc]"}`}>{critical ? "Critical" : item.priority === "important" ? "Important" : "Routine"}</span><span className="text-[10px] font-medium text-[#747579] dark:text-[#b5b6b9]">{topics.find(topic => topic.id === item.topicId)?.name || item.category}</span>{isUnread && <span className="unread-marker ml-auto inline-flex items-center gap-1.5 text-[10px] font-semibold"><span aria-hidden="true" />Unread</span>}</div><button type="button" className="block min-h-11 text-left text-[19px] font-semibold leading-7 tracking-[-0.35px] text-[#2f345d] dark:text-[#e7eafb] outline-offset-4 transition hover:text-[#575cce] dark:hover:text-[#a8b3ff]" onClick={() => open(item)}>{item.title}</button><p className="mt-2 line-clamp-2 text-[13px] leading-[1.8] text-[#717276] dark:text-[#b5b6b9]">{item.body}</p><div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f1f5] dark:border-[#28292b] pt-4"><div className="flex items-center gap-2"><span className="flex size-6 items-center justify-center rounded-full bg-[#e8ebfb] dark:bg-[#1d2143] text-[9px] font-semibold text-[#61689d] dark:text-[#b5b6b9]">{(author?.name || "Summit Team").split(" ").map((part) => part[0]).slice(0, 2).join("")}</span><span className="text-[10px] text-[#6e6f73] dark:text-[#b5b6b9]">{author?.name || "Summit team"}<span className="mx-1.5 text-[#bfc0c4] dark:text-[#b5b6b9]">·</span>{day(item.createdAt)}</span></div><button type="button" onClick={() => open(item)} className={`inline-flex min-h-11 items-center gap-1.5 text-[11px] font-semibold ${acknowledged ? "text-[#777fb4] dark:text-[#b2bcfc]" : "text-[#575cce] dark:text-[#a8b3ff]"}`}>{readOnly ? <>View update <ArrowRight size={13} /></> : item.authorId === data.session.employeeId ? <>View sent update <ArrowRight size={13} /></> : acknowledged ? <><CircleCheck size={13} /> Confirmed</> : requiresConfirmation ? <>Read & confirm <ArrowRight size={13} /></> : <>{receipt?.readAt ? "Read again" : "Read update"} <ArrowRight size={13} /></>}</button></div></div>
        </article>;
      })}</div>
      <p className="mt-6 flex items-center justify-center gap-2 text-[11px] text-[#77787c] dark:text-[#b5b6b9]"><Check size={12} /> You’re seeing updates relevant to your role and store.</p>
    </div></div>

    {selected && <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); close(); }} onClick={(event) => { if (event.target === dialog.current) close(); }} aria-labelledby="announcement-dialog-title" className="fixed inset-0 m-auto max-h-[92dvh] w-[calc(100%_-_24px)] max-w-[720px] overflow-y-auto rounded-2xl border-0 bg-white dark:bg-[#0d0e10] p-0 text-[#33375b] dark:text-[#e7eafb] shadow-2xl backdrop:bg-[#28282c]/45 dark:backdrop:bg-[#000000]/75">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#ebebf0] dark:border-[#28292b] bg-white/95 dark:bg-[#0d0e10]/95 px-6 py-4 backdrop-blur"><span className="flex items-center gap-2 text-xs font-medium text-[#8087b3] dark:text-[#b5b6b9]"><Bell size={14} /> {selected.authorId === data.session.employeeId ? "Your announcement" : "Announcement"}</span><button type="button" onClick={close} aria-label="Close announcement" className="flex size-11 items-center justify-center rounded-lg text-[#626a9a] dark:text-[#b5b6b9] transition hover:bg-[#edf0ff] dark:hover:bg-[#1d2143]"><X size={19} /></button></div>
      <div className="px-6 py-7 sm:px-9"><div className="mb-4 flex flex-wrap items-center gap-2"><span className={`rounded-md px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider ${selected.priority === "critical" ? "bg-[#fff0e8] dark:bg-[#271610] text-[#ae6d4f] dark:text-[#f1b9a0]" : "bg-[#ebeeff] dark:bg-[#171940] text-[#6e78cc] dark:text-[#b2bcfc]"}`}>{selected.priority}</span><span className="text-xs text-[#69709f] dark:text-[#b5b6b9]">{selectedTopic?.name || selected.category}</span></div><h2 id="announcement-dialog-title" className="text-2xl font-semibold leading-8 tracking-[-0.5px] text-[#2e325a] dark:text-[#e7eafb]">{selected.title}</h2><p className="mt-3 text-xs text-[#69709f] dark:text-[#b5b6b9]">{data.employees.find((person) => person.id === selected.authorId)?.name || "Summit team"} <span className="mx-1">·</span> {time(selected.createdAt)}</p><div className="my-6 h-px bg-[#e7ebfe] dark:bg-[#28292b]" /><div className="whitespace-pre-wrap text-[14px] leading-[1.9] text-[#6b73a4] dark:text-[#b5b6b9]"><LinkedText text={selected.body} /></div>{selectedTopic?.kind === "scheduling" && <PolicySourceNote body={selected.body} />}
        {selected.dueAt && selectedRequiresConfirmation && !selectedReceipt?.acknowledgedAt && <p className="mt-5 flex items-center gap-2 rounded-lg bg-[#faf6e9] dark:bg-[#221c0d] px-4 py-3 text-xs text-[#9a8a58] dark:text-[#ddc88e]"><Clock3 size={14} /> Please confirm by {time(selected.dueAt)}.</p>}
        {selectedTopic ? <div className="mt-6 rounded-xl border border-[#e6e7eb] dark:border-[#28292b] bg-[#f8f9fd] dark:bg-[#161618] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="flex gap-2"><Sparkles className="mt-0.5 shrink-0 text-[#828cd6] dark:text-[#b5b6b9]" size={17} /><div><p className="text-sm font-semibold text-[#5961a3] dark:text-[#e7eafb]">Questions about this update?</p></div></div><button type="button" onClick={() => setAssistantOpen(!assistantOpen)} aria-expanded={assistantOpen} className="min-h-11 rounded-lg border border-[#e1e2e6] dark:border-[#28292b] bg-white dark:bg-[#0d0e10] px-3 py-2 text-xs font-semibold text-[#6f79ce] dark:text-[#b5b6b9]">{assistantOpen ? "Hide assistance" : "Ask a question"}</button></div><div hidden={!assistantOpen} className="mt-4"><PolicyChat topic={selectedTopic} announcementId={selected.id} /></div></div> : <p className="mt-6 text-xs leading-6 text-[#6970a0] dark:text-[#b5b6b9]">Ask your store manager if you need clarification.</p>}
        {!readOnly && actionError && <div className="mt-4 rounded-lg bg-[#fff1eb] dark:bg-[#271610] p-4 text-xs leading-5 text-[#a6674a] dark:text-[#f1b9a0]" role="alert"><p>{actionError}</p>{!selectedReceipt?.readAt && readSuccess !== selected.id && <button type="button" onClick={() => void markRead(selected)} disabled={reading} className="mt-2 font-semibold underline underline-offset-2">Retry saving read receipt</button>}</div>}
        <div className="mt-7 border-t border-[#e6eaff] dark:border-[#28292b] pt-5">{readOnly ? <div className="rounded-xl border border-[#e4e5e9] dark:border-[#28292b] bg-[#f5f6fb] dark:bg-[#19191b] p-4"><p className="text-sm font-semibold text-[#49508b] dark:text-[#e7eafb]">Associate response status</p><p className="mt-2 text-xs leading-6 text-[#656c9d] dark:text-[#b5b6b9]">{selectedReceipt?.readAt ? "Read " + time(selectedReceipt.readAt) : "Not read yet"}<br />{selectedReceipt?.acknowledgedAt ? "Confirmed " + time(selectedReceipt.acknowledgedAt) : selectedRequiresConfirmation ? "Awaiting confirmation" : "No confirmation required"}</p><p className="mt-3 text-xs leading-5 text-[#656c9d] dark:text-[#b5b6b9]">Preview only. Read and confirmation status belongs to this associate.</p><button type="button" onClick={close} className="mt-3 min-h-11 rounded-lg border border-[#dedfe3] dark:border-[#333865] px-4 py-2 text-xs font-semibold text-[#5d65b9] dark:text-[#bac4fe]">Close update</button></div> : selectedRequiresConfirmation && selectedReceipt?.acknowledgedAt ? <div className="flex items-start gap-3 rounded-xl bg-[#eceffe] dark:bg-[#171940] p-4"><CircleCheck size={21} className="mt-0.5 shrink-0 text-[#747edb] dark:text-[#b2bcfc]" /><div><p className="text-sm font-semibold text-[#555bba] dark:text-[#b2bcfc]">You’ve confirmed this update</p><p className="mt-1 text-xs leading-5 text-[#868fd0] dark:text-[#b5b6b9]">Saved {time(selectedReceipt.acknowledgedAt)}. Your manager can see your confirmation.</p></div></div> : selectedRequiresConfirmation ? <><button type="button" onClick={() => void acknowledge()} disabled={reading || acknowledging || (!selectedReceipt?.readAt && readSuccess !== selected.id)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#575cce] dark:bg-[#5559cb] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#494dae] dark:hover:bg-[#3f41a2] disabled:cursor-not-allowed disabled:opacity-45">{acknowledging || reading ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCheck size={17} />}{acknowledging ? "Saving confirmation…" : reading ? "Recording your read receipt…" : "Confirm I’ve read this"}</button><p className="mt-3 text-center text-xs leading-5 text-[#6971a4] dark:text-[#b5b6b9]">Your name and confirmation time will be shared with your manager.</p></> : <div className="flex items-center justify-between gap-3"><p className="flex items-center gap-1.5 text-xs text-[#8a94d0] dark:text-[#b5b6b9]">{reading ? <LoaderCircle size={14} className="animate-spin" /> : <Check size={14} />}{selected.authorId === data.session.employeeId ? "You sent this update · no confirmation needed" : reading ? "Saving read receipt…" : selectedReceipt?.readAt || readSuccess === selected.id ? "Viewed · no confirmation needed" : "No confirmation needed"}</p><button type="button" onClick={close} className="min-h-11 rounded-lg bg-[#ebeefe] dark:bg-[#1d2143] px-4 py-2.5 text-xs font-semibold text-[#6871d4] dark:text-[#b2bcfc]">Done</button></div>}</div>
      </div>
    </dialog>}
  </div>;
}
