"use client";

import { useCallback, useEffect, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { FatalSyncError, runBulkSync, type BulkResult } from "@/lib/bulk-sync";
import { SYNC_MESSAGES } from "@/lib/sync-messages";
import type { SyncedPR, SyncResult } from "@/lib/notion-sync";
import { AlertCircle, ArrowUpRight, BarChart3, ChevronRight, Clock, Database, FileText, GitPullRequest, Loader2 } from "lucide-react";
import { GithubIcon as Github } from "@/components/icons/GithubIcon";
import { motion } from "framer-motion";
import { IMPACT_COLORS } from "@/lib/impact";

interface PRListItem {
  id: number;
  number: number;
  title: string;
  state: string;
  created_at: string;
  merged_at: string | null;
  user: { login: string; avatar_url: string } | null;
  head: { ref: string };
  base: { ref: string };
}

const BLOCKS_PER_PAGE = 10; // Rough size of one Notion page, used to warn about the free block limit

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : String(e));

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const owner = searchParams.get("owner");
  const repo = searchParams.get("repo");

  const { githubToken, notionToken, notionDatabaseId } = useStore();
  const [prs, setPrs] = useState<PRListItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [listError, setListError] = useState<string | null>(null);

  // null until Notion has answered
  const [synced, setSynced] = useState<Map<number, SyncedPR> | null>(null);
  const [notionError, setNotionError] = useState<string | null>(null);

  const [syncingId, setSyncingId] = useState<number | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [bulk, setBulk] = useState<{ tried: number; total: number } | null>(null);
  const [bulkResult, setBulkResult] = useState<BulkResult | null>(null);
  const stopBulk = useRef(false);

  const notionReady = Boolean(notionToken && notionDatabaseId);
  const busy = syncingId !== null;

  const loadPRs = useCallback(async (pageNumber: number): Promise<{ prs: PRListItem[]; hasMore: boolean }> => {
    const query = new URLSearchParams({ owner: owner!, repo: repo!, page: String(pageNumber) });
    const res = await fetch(`/api/github/prs?${query}`, { headers: { Authorization: `Bearer ${githubToken}` } });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    return data;
  }, [githubToken, owner, repo]);

  useEffect(() => {
    if (!githubToken) {
      // After a refresh the first render has no saved login yet, so ask the store itself.
      if (!useStore.getState().githubToken) router.push("/connect");
      return;
    }
    if (!owner || !repo) {
      router.push("/repos");
      return;
    }
    let cancelled = false;
    loadPRs(1)
      .then((data) => {
        if (cancelled) return;
        setPrs(data.prs);
        setHasMore(data.hasMore);
        setPage(1);
        setListError(null);
      })
      .catch((e) => !cancelled && setListError(errorMessage(e)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
      stopBulk.current = true; // Leaving the page ends a bulk sync after the current PR
    };
  }, [githubToken, owner, repo, router, loadPRs]);

  useEffect(() => {
    if (!notionToken || !notionDatabaseId || !owner || !repo) return;
    let cancelled = false;
    const query = new URLSearchParams({ databaseId: notionDatabaseId, repo: `${owner}/${repo}` });
    fetch(`/api/notion/status?${query}`, { headers: { Authorization: `Bearer ${notionToken}` } })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        if (cancelled) return;
        setSynced(new Map((data.synced as SyncedPR[]).map((p) => [p.number, p])));
        setNotionError(null);
      })
      .catch((e) => !cancelled && setNotionError(errorMessage(e)));
    return () => {
      cancelled = true;
    };
  }, [notionToken, notionDatabaseId, owner, repo]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const data = await loadPRs(page + 1);
      // A PR updated in the meantime can appear on two pages.
      setPrs((current) => [...current, ...data.prs.filter((p) => !current.some((c) => c.id === p.id))]);
      setHasMore(data.hasMore);
      setPage(page + 1);
      setListError(null);
    } catch (e) {
      setListError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  const askToConnectNotion = () => {
    if (confirm("Notion is not fully configured (missing database). Would you like to set it up now?")) {
      router.push("/connect");
    }
  };

  const syncOne = async (number: number): Promise<SyncResult> => {
    setSyncingId(number);
    try {
      const query = new URLSearchParams({ owner: owner!, repo: repo!, pr: String(number) });
      const detailRes = await fetch(`/api/github/pr-detail?${query}`, {
        headers: { Authorization: `Bearer ${githubToken}` },
      });
      const detail = await detailRes.json();
      if (!detailRes.ok) throw new Error(detail.error);

      const syncRes = await fetch("/api/notion/sync", {
        method: "POST",
        body: JSON.stringify({
          notionToken,
          databaseId: notionDatabaseId,
          pr: detail.pr,
          repoFullName: `${owner}/${repo}`,
        }),
      });
      const result = await syncRes.json();
      if (!syncRes.ok) {
        // Bad token, no access, free blocks used up, or database missing: every other PR would fail too.
        if ([401, 403, 404].includes(syncRes.status)) throw new FatalSyncError(result.error);
        throw new Error(result.error);
      }
      setSynced((current) => new Map(current).set(number, { number, url: result.url, impact: result.impact }));
      return result;
    } finally {
      setSyncingId(null);
    }
  };

  const handleSync = async (number: number) => {
    if (!notionReady) return askToConnectNotion();
    try {
      const result = await syncOne(number);
      alert(SYNC_MESSAGES[result.action]);
    } catch (e) {
      alert(`Sync failed: ${errorMessage(e)}`);
    }
  };

  const handleBulkSync = async () => {
    if (!notionReady) return askToConnectNotion();
    // Oldest first, so the Notion pages are created in the order the work happened.
    const numbers = [...selected].sort((a, b) => a - b);
    const isNew = numbers.filter((n) => !synced?.has(n)).length;
    const warning = isNew
      ? `\n\nThis adds roughly ${isNew * BLOCKS_PER_PAGE} blocks or more to Notion. Free workspaces can have a lifetime block limit, and deleting pages does not give blocks back.`
      : "";
    if (!confirm(`Sync ${numbers.length} PR${numbers.length === 1 ? "" : "s"} to Notion?${warning}`)) return;

    stopBulk.current = false;
    setBulkResult(null);
    setBulk({ tried: 0, total: numbers.length });
    const result = await runBulkSync(
      numbers,
      async (number) => {
        await syncOne(number);
        setSelected((current) => {
          const next = new Set(current);
          next.delete(number);
          return next;
        });
      },
      {
        onProgress: (tried) => setBulk({ tried, total: numbers.length }),
        shouldStop: () => stopBulk.current,
      }
    );
    setBulk(null);
    setBulkResult(result);
  };

  const toggle = (number: number) => {
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(number)) next.add(number);
      return next;
    });
  };

  const syncedPRs = prs.flatMap((p) => synced?.get(p.number) ?? []);
  const notSynced = prs.filter((p) => !synced?.has(p.number));
  const highImpact = syncedPRs.filter((p) => p.impact === "HIGH" || p.impact === "CRITICAL").length;
  const more = hasMore ? "+" : "";

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-screen gap-4">
      <Loader2 className="w-10 h-10 text-primary animate-spin" />
      <p className="text-gray-500 font-space text-xs">Parsing Repo History...</p>
    </div>
  );

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white flex">
      {/* Sidebar */}
      <aside className="w-64 border-r border-white/5 bg-surface/30 backdrop-blur-xl hidden lg:flex flex-col sticky top-0 h-screen">
        <div className="p-6">
          <div className="flex items-center gap-2 mb-10 cursor-pointer" onClick={() => router.push("/repos")}>
            <div className="w-8 h-8 bg-primary rounded flex items-center justify-center">
              <Github className="w-5 h-5" />
            </div>
            <span className="font-space font-black tracking-tighter text-xl">Merge Notes</span>
          </div>

          <nav className="space-y-2">
            <button className="w-full flex items-center gap-3 px-4 py-3 bg-primary/10 text-primary rounded-xl font-bold text-sm">
              <BarChart3 className="w-4 h-4" /> Dashboard
            </button>
            <button onClick={() => router.push("/sync")} className="w-full flex items-center gap-3 px-4 py-3 text-gray-400 hover:bg-white/5 rounded-xl text-sm transition-all">
              <Clock className="w-4 h-4" /> Sync History
            </button>
            <button onClick={() => router.push("/connect")} className="w-full flex items-center gap-3 px-4 py-3 text-gray-400 hover:bg-white/5 rounded-xl text-sm transition-all">
              <Database className="w-4 h-4" /> Settings
            </button>
          </nav>
        </div>

        <div className="mt-auto p-6 border-t border-white/5">
           <div className="text-[10px] text-gray-500 uppercase tracking-widest font-bold mb-4">Target Workspace</div>
           <div className="flex items-center justify-between p-3 glass rounded-xl group relative">
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 bg-secondary rounded flex items-center justify-center text-black font-black text-[10px]">N</div>
                <div className="text-xs truncate max-w-[100px]">{notionDatabaseId ? "Connected" : "Not Linked"}</div>
              </div>
              <button 
                onClick={() => router.push("/connect")}
                className="text-[10px] text-primary font-bold hover:underline"
              >
                Change
              </button>
           </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto">
        <header className="p-8 border-b border-white/5 flex items-center justify-between bg-surface/20">
          <div>
            <div className="flex items-center gap-2 text-xs text-gray-500 mb-2 font-space">
              <span className="hover:text-white cursor-pointer" onClick={() => router.push("/repos")}>Repositories</span>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-300 font-bold">{owner}/{repo}</span>
            </div>
            <h1 className="text-3xl font-black font-space">Pull Requests</h1>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {bulk ? (
              <>
                <span className="text-xs text-gray-400" role="status">Syncing {Math.min(bulk.tried + 1, bulk.total)} of {bulk.total}...</span>
                <button onClick={() => { stopBulk.current = true; }} className="glass px-4 py-2 text-xs font-bold hover:bg-white/5">
                  Stop
                </button>
              </>
            ) : (
              <>
                {selected.size > 0 ? (
                  <button onClick={() => setSelected(new Set())} className="glass px-4 py-2 text-xs font-bold hover:bg-white/5">
                    Clear
                  </button>
                ) : null}
                <button
                  onClick={() => setSelected(new Set(notSynced.map((p) => p.number)))}
                  disabled={!synced || notSynced.length === 0}
                  className="glass px-4 py-2 text-xs font-bold hover:bg-white/5 disabled:opacity-50"
                >
                  Select not synced
                </button>
                <button
                  onClick={handleBulkSync}
                  disabled={selected.size === 0 || busy}
                  className="btn-primary px-4 py-2 text-xs disabled:opacity-50"
                >
                  Sync selected ({selected.size})
                </button>
              </>
            )}
          </div>
        </header>

        <div className="p-8">
          {[listError && `Could not load pull requests: ${listError}`, notionError && `Could not check Notion: ${notionError}`]
            .filter(Boolean)
            .map((message) => (
              <div key={message} role="alert" className="flex items-center gap-2 text-error text-xs bg-error/10 p-3 mb-6 rounded-lg border border-error/20">
                <AlertCircle className="w-4 h-4 shrink-0" /> {message}
              </div>
            ))}

          {bulkResult && (
            <div role="status" className="glass p-4 mb-6 text-sm">
              <div className="flex items-start justify-between gap-4">
                <p className="font-bold">
                  Synced {bulkResult.done} PR{bulkResult.done === 1 ? "" : "s"}
                  {bulkResult.failed.length > 0 && `, ${bulkResult.failed.length} failed`}
                </p>
                <button onClick={() => setBulkResult(null)} className="text-xs text-gray-400 hover:text-white">Dismiss</button>
              </div>
              {bulkResult.stopped && <p className="text-xs text-gray-400 mt-1">Ended early: {bulkResult.stopped}</p>}
              <ul className="text-xs text-error mt-2 space-y-1">
                {bulkResult.failed.map((f) => <li key={f.number}>#{f.number}: {f.error}</li>)}
              </ul>
            </div>
          )}

          {/* Stats Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6 mb-12">
            <div className="glass-card p-6 border-l-4 border-primary">
              <div className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-2">Total PRs</div>
              <div className="text-4xl font-space font-black">{prs.length}{more}</div>
            </div>
            <div className="glass-card p-6 border-l-4 border-secondary">
              <div className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-2">Synced</div>
              <div className="text-4xl font-space font-black text-secondary">{synced ? `${syncedPRs.length} / ${prs.length}${more}` : "–"}</div>
            </div>
            <div className="glass-card p-6 border-l-4 border-success">
              <div className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-2">Merged</div>
              <div className="text-4xl font-space font-black text-success">{prs.filter(p => p.merged_at).length}{more}</div>
            </div>
            <div className="glass-card p-6 border-l-4 border-accent">
              <div className="text-gray-500 text-xs font-bold uppercase tracking-widest mb-2">High Impact (synced)</div>
              <div className="text-4xl font-space font-black text-accent">{synced ? highImpact : "–"}</div>
            </div>
          </div>

          {/* PR List */}
          <div className="space-y-4">
            {prs.map((pr, idx) => {
              const page = synced?.get(pr.number);
              const impact = page?.impact;

              return (
                <motion.div
                  key={pr.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(idx, 10) * 0.05 }}
                  className="glass-card group flex flex-col md:flex-row md:items-center justify-between p-6 gap-6 relative overflow-hidden"
                >
                  <div className="flex items-center gap-6 relative z-10">
                    <input
                      type="checkbox"
                      checked={selected.has(pr.number)}
                      onChange={() => toggle(pr.number)}
                      disabled={bulk !== null}
                      aria-label={`Select PR #${pr.number}`}
                      className="w-4 h-4 shrink-0 accent-primary cursor-pointer"
                    />
                    <div className="flex flex-col items-center">
                      <img src={pr.user?.avatar_url} className="w-10 h-10 rounded-full border-2 border-white/10" alt="avatar" />
                      <div className="text-[10px] text-gray-500 mt-1 font-bold">@{pr.user?.login}</div>
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-1">
                        <span className="text-xs font-mono text-gray-500">#{pr.number}</span>
                        <h3 className="font-bold text-lg group-hover:text-primary transition-colors cursor-pointer" onClick={() => router.push(`/pr/${owner}/${repo}/${pr.number}`)}>
                          {pr.title}
                        </h3>
                        {pr.merged_at && <span className="bg-primary/20 text-primary text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Merged</span>}
                        {pr.state === "open" && <span className="bg-success/20 text-success text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Open</span>}
                        {page && (
                          <a href={page.url} target="_blank" rel="noreferrer" className="bg-secondary/20 text-secondary text-[10px] px-2 py-0.5 rounded-full font-bold uppercase flex items-center gap-1 hover:underline">
                            <FileText className="w-3 h-3" /> In Notion
                          </a>
                        )}
                      </div>
                      
                      <div className="flex items-center gap-4 text-xs text-gray-500">
                         <div className="flex items-center gap-1"><GitPullRequest className="w-3 h-3" /> {pr.head.ref} → {pr.base.ref}</div>
                         <div>{new Date(pr.created_at).toLocaleDateString()}</div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-6 relative z-10 shrink-0">
                    <div className="text-right">
                       <div className="text-[10px] font-bold text-gray-500 mb-1 uppercase tracking-tighter">Impact Score</div>
                       <div className="flex items-center gap-2">
                          {impact ? (
                            <span className="text-xs font-black" style={{ color: IMPACT_COLORS[impact] }}>{impact}</span>
                          ) : (
                            <span className="text-xs text-gray-600">{page ? "Sync again to see" : "Not synced"}</span>
                          )}
                       </div>
                    </div>

                    <div className="h-10 w-px bg-white/5 hidden md:block" />

                    <button
                      onClick={() => handleSync(pr.number)}
                      disabled={busy || bulk !== null}
                      className="glass px-6 py-2.5 rounded-xl text-sm font-bold flex items-center gap-2 hover:bg-primary hover:text-white hover:border-primary transition-all group/btn disabled:opacity-50"
                    >
                      {syncingId === pr.number ? <Loader2 className="w-4 h-4 animate-spin text-primary" /> : <Database className="w-4 h-4 text-primary group-hover/btn:text-white" />}
                      {syncingId === pr.number ? "Syncing..." : page ? "Sync again" : "Sync to Notion"}
                    </button>

                    <button className="p-2 hover:bg-white/5 rounded-lg text-gray-500 hover:text-white transition-colors" onClick={() => router.push(`/pr/${owner}/${repo}/${pr.number}`)}>
                      <ArrowUpRight className="w-5 h-5" />
                    </button>
                  </div>
                  
                  {/* Background Accents */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 blur-3xl -z-0 pointer-events-none" />
                </motion.div>
              );
            })}
          </div>

          {prs.length === 0 && !listError && (
            <p className="text-center py-20 text-gray-500 text-sm">This repository has no pull requests.</p>
          )}
          {hasMore && (
            <button onClick={handleLoadMore} disabled={loadingMore} className="glass w-full py-4 mt-6 text-sm font-bold hover:bg-white/5 disabled:opacity-50">
              {loadingMore ? "Loading..." : "Load more"}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center"><Loader2 className="w-10 h-10 text-primary animate-spin" /></div>}>
      <DashboardContent />
    </Suspense>
  );
}
