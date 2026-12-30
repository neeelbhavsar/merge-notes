"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useParams } from "next/navigation";
import { useStore } from "@/lib/store";
import { SYNC_MESSAGES } from "@/lib/sync-messages";
import type { SyncResult } from "@/lib/notion-sync";
import { 
  FileText, CheckCircle2, ChevronRight, Loader2, GitPullRequest, 
  ArrowLeft, ExternalLink, Zap, BarChart3, Clock, AlertCircle, Database
} from "lucide-react";
import { GithubIcon as Github } from "@/components/icons/GithubIcon";
import { motion } from "framer-motion";
import { calculateImpactScore, IMPACT_COLORS, IMPACT_BG, ImpactLevel } from "@/lib/impact";
import ReactDiffViewer from "react-diff-viewer-continued";

function PRDetailContent() {
  const router = useRouter();
  const params = useParams();
  const { owner, repo, number } = params as { owner: string; repo: string; number: string };

  const { githubToken, notionToken, notionDatabaseId } = useStore();
  const [pr, setPr] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!githubToken || !owner || !repo || !number) return;

    const fetchDetail = async () => {
      try {
        const res = await fetch(`/api/github/pr-detail?owner=${owner}&repo=${repo}&pr=${number}`, {
          headers: { Authorization: `Bearer ${githubToken}` },
        });
        const data = await res.json();
        if (res.ok) setPr(data.pr);
      } catch (e) {
        console.error("Failed to fetch PR detail", e);
      } finally {
        setLoading(false);
      }
    };
    fetchDetail();
  }, [githubToken, owner, repo, number]);

  const handleSync = async () => {
    if (!notionToken || !notionDatabaseId) {
       if (confirm("Notion is not fully configured (missing database). Would you like to set it up now?")) {
         router.push("/connect");
       }
       return;
    }
    setSyncing(true);
    try {
      const res = await fetch("/api/notion/sync", {
        method: "POST",
        body: JSON.stringify({
          notionToken,
          databaseId: notionDatabaseId,
          pr,
          repoFullName: `${owner}/${repo}`
        })
      });
      const data = await res.json();
      if (res.ok) alert(SYNC_MESSAGES[data.action as SyncResult["action"]]);
      else throw new Error(data.error);
    } catch (e: any) {
      alert(`Sync failed: ${e.message}`);
    } finally {
      setSyncing(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-screen gap-4 bg-[#0a0a0f]">
      <Loader2 className="w-10 h-10 text-primary animate-spin" />
      <p className="text-gray-500 font-space text-xs">Decrypting Payload...</p>
    </div>
  );

  if (!pr) return <div className="p-20 text-center">PR not found.</div>;

  const impact = calculateImpactScore(pr);

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white">
      {/* Header */}
      <header className="border-b border-white/5 bg-surface/30 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => router.back()} className="p-2 hover:bg-white/5 rounded-lg transition-colors">
              <ArrowLeft className="w-5 h-5 text-gray-400" />
            </button>
            <div className="flex items-center gap-2 text-xs text-gray-500 font-space hidden sm:flex">
              <span className="hover:text-white cursor-pointer" onClick={() => router.push("/repos")}>Repos</span>
              <ChevronRight className="w-3 h-3" />
              <span className="hover:text-white cursor-pointer" onClick={() => router.push(`/dashboard?owner=${owner}&repo=${repo}`)}>{repo}</span>
              <ChevronRight className="w-3 h-3" />
              <span className="text-gray-300">PR #{pr.number}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <a href={pr.html_url} target="_blank" className="glass px-4 py-2 flex items-center gap-2 text-xs hover:bg-white/5 transition-all hidden md:flex">
              <ExternalLink className="w-3.5 h-3.5" /> View on GitHub
            </a>
            <div className="flex gap-1">
              <button 
                onClick={handleSync}
                disabled={syncing}
                className="btn-primary py-2 px-6 flex items-center gap-2 text-sm disabled:opacity-50 rounded-r-none border-r border-white/20"
              >
                {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                {syncing ? "Syncing..." : "Sync to Notion"}
              </button>
              <button 
                onClick={() => router.push("/connect")}
                className="btn-primary py-2 px-3 flex items-center justify-center rounded-l-none"
                title="Change Database"
              >
                <Database className="w-3.5 h-3.5 opacity-60" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
          {/* Main Content (Left) */}
          <div className="lg:col-span-2 space-y-12">
            {/* Title & Stats */}
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
              <h1 className="text-4xl font-black font-space mb-4 tracking-tight leading-tight">
                {pr.title}
              </h1>
              
              <div className="flex flex-wrap items-center gap-4 mb-8">
                 <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-full">
                    <img src={pr.user.avatar_url} className="w-5 h-5 rounded-full" alt="avatar" />
                    <span className="text-xs font-bold font-space">@{pr.user.login}</span>
                 </div>
                 <div className="h-4 w-px bg-white/10" />
                 <div className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-widest ${pr.merged_at ? 'bg-primary/20 text-primary' : 'bg-success/20 text-success'}`}>
                    {pr.merged_at ? "Merged" : "Open"}
                 </div>
                 <div className="flex items-center gap-2 text-xs text-gray-400">
                    <Clock className="w-3.5 h-3.5" /> {new Date(pr.created_at).toLocaleDateString()}
                 </div>
              </div>

              {/* Impact Card */}
              <div className="glass-card p-6 flex items-center justify-between border-l-4" style={{ borderColor: IMPACT_COLORS[impact.level] }}>
                 <div>
                    <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1">Risk Assessment</div>
                    <div className="text-2xl font-black font-space" style={{ color: IMPACT_COLORS[impact.level] }}>{impact.level} IMPACT</div>
                    <p className="text-xs text-gray-400 mt-1">Found {impact.breakdown.complexityFactor} complexity indicators in files.</p>
                 </div>
                 <div className="relative w-20 h-20 flex items-center justify-center">
                    <svg className="w-20 h-20 -rotate-90">
                       <circle cx="40" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="6" className="text-white/5" />
                       <circle cx="40" cy="40" r="34" fill="none" stroke={IMPACT_COLORS[impact.level]} strokeWidth="6" strokeDasharray={213} strokeDashoffset={213 - (213 * impact.score) / 100} className="transition-all duration-1000 shadow-lg" />
                    </svg>
                    <span className="absolute text-sm font-space font-black">{impact.score}</span>
                 </div>
              </div>
            </motion.div>

            {/* Why This PR */}
            <section>
               <h2 className="text-xl font-bold font-space flex items-center gap-2 mb-4">
                  <FileText className="w-5 h-5 text-primary" /> Why This PR
               </h2>
               <div className="glass p-6 text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                  {pr.body || "No description provided."}
               </div>
            </section>

            {/* Diff Viewer / Files */}
            <section className="space-y-6">
               <h2 className="text-xl font-bold font-space flex items-center gap-2 mb-4">
                  <Zap className="w-5 h-5 text-success" /> Code Changes
               </h2>
               {pr.files.slice(0, 5).map((file: any) => (
                 <div key={file.filename} className="glass overflow-hidden">
                    <div className="p-4 bg-white/5 border-b border-white/5 flex items-center justify-between">
                       <div className="flex items-center gap-2">
                          <code className="text-xs text-primary font-bold">{file.filename}</code>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${file.status === 'added' ? 'bg-success/20 text-success' : 'bg-yellow-500/20 text-yellow-500'}`}>
                             {file.status.toUpperCase()}
                          </span>
                       </div>
                       <div className="text-[10px] font-mono">
                          <span className="text-success">+{file.additions}</span> <span className="text-error">-{file.deletions}</span>
                       </div>
                    </div>
                    {file.patch ? (
                      <ReactDiffViewer
                        oldValue=""
                        newValue={file.patch}
                        splitView={false}
                        useDarkTheme={true}
                        hideLineNumbers={false}
                        styles={{
                          variables: { dark: { diffViewerBackground: "transparent" } },
                          line: { fontSize: '11px' }
                        }}
                      />
                    ) : (
                      <div className="p-8 text-center text-xs text-gray-600">No patch available for this file type.</div>
                    )}
                 </div>
               ))}
               {pr.files.length > 5 && (
                 <div className="text-center p-4">
                    <p className="text-xs text-gray-500 italic">...and {pr.files.length - 5} more files. Sync to Notion to see full inventory.</p>
                 </div>
               )}
            </section>
          </div>

          {/* Sidebar (Right) */}
          <div className="space-y-8">
             {/* Timeline */}
             <div className="glass-card p-6">
                <h3 className="font-bold font-space mb-6 flex items-center gap-2">
                   <Clock className="w-4 h-4 text-gray-400" /> Lifecycle
                </h3>
                <div className="space-y-6 relative ml-2">
                   <div className="absolute left-[7px] top-0 bottom-0 w-px bg-white/10" />
                   {[
                     { label: "PR Opened", date: pr.created_at, active: true },
                     { label: pr.merged_at ? "Merged" : "Status Check", date: pr.merged_at || pr.closed_at || pr.created_at, active: !!pr.merged_at }
                   ].map((item, i) => (
                     <div key={i} className="flex gap-6 relative">
                        <div className={`w-3.5 h-3.5 rounded-full border-2 ${item.active ? 'bg-primary border-primary shadow-[0_0_8px_rgba(108,99,255,1)]' : 'bg-[#0a0a0f] border-white/20'} relative z-10 mt-1`} />
                        <div>
                           <div className={`text-xs font-bold ${item.active ? 'text-white' : 'text-gray-500'}`}>{item.label}</div>
                           <div className="text-[10px] text-gray-600">{new Date(item.date).toLocaleString()}</div>
                        </div>
                     </div>
                   ))}
                </div>
             </div>

             {/* Smart Tags */}
             <div className="glass-card p-6">
                <h3 className="font-bold font-space mb-4 flex items-center gap-2">
                   <Database className="w-4 h-4 text-gray-400" /> Smart Tags
                </h3>
                <div className="flex flex-wrap gap-2">
                   {pr.labels.map((l: any) => (
                     <span key={l.name} className="text-[10px] font-bold px-2 py-1 rounded bg-white/5 border border-white/10" style={{ color: '#' + l.color }}>
                        {l.name}
                     </span>
                   ))}
                   {!pr.labels.length && <p className="text-xs text-gray-500 italic">No labels assigned in GitHub.</p>}
                </div>
             </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function PRDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0a0a0f] flex items-center justify-center"><Loader2 className="w-10 h-10 text-primary animate-spin" /></div>}>
      <PRDetailContent />
    </Suspense>
  );
}
