"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { Search, Star, Clock, ArrowRight, Loader2, LogOut, FileText } from "lucide-react";
import { GithubIcon as Github } from "@/components/icons/GithubIcon";
import { motion } from "framer-motion";

export default function ReposPage() {
  const router = useRouter();
  const { githubToken, user, logout } = useStore();
  const [repos, setRepos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!githubToken) {
      // After a refresh the first render has no saved login yet, so ask the store itself.
      if (!useStore.getState().githubToken) router.push("/connect");
      return;
    }

    const fetchRepos = async () => {
      try {
        const res = await fetch("/api/github/connect", {
          method: "POST",
          body: JSON.stringify({ token: githubToken }),
        });
        const data = await res.json();
        if (res.ok) setRepos(data.repos);
      } catch (e) {
        console.error("Failed to fetch repos", e);
      } finally {
        setLoading(false);
      }
    };
    fetchRepos();
  }, [githubToken, router]);

  const filteredRepos = repos.filter(r => 
    r.full_name.toLowerCase().includes(search.toLowerCase()) ||
    (r.language && r.language.toLowerCase().includes(search.toLowerCase()))
  );

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white">
      {/* Sidebar-like Top Nav */}
      <header className="border-b border-white/5 bg-surface/50 backdrop-blur-md sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 cursor-pointer" onClick={() => router.push("/")}>
              <div className="w-8 h-8 bg-primary rounded flex items-center justify-center">
                <Github className="w-5 h-5" />
              </div>
              <span className="font-space font-black tracking-tighter text-xl">Merge Notes</span>
            </div>
            <div className="h-6 w-px bg-white/10" />
            <div className="flex items-center gap-3">
              <img src={user?.avatar_url} className="w-8 h-8 rounded-full border border-white/10" alt="avatar" />
              <div className="hidden sm:block">
                <div className="text-xs font-bold font-space">@{user?.login}</div>
                <div className="text-[10px] text-gray-500 uppercase tracking-widest">Connected</div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
             <button onClick={logout} className="p-2 hover:bg-white/5 rounded-lg transition-colors group">
                <LogOut className="w-5 h-5 text-gray-400 group-hover:text-error" />
             </button>
          </div>
        </div>
      </header>

      <div className="container mx-auto px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-12">
          <div>
            <h1 className="text-4xl font-black font-space mb-2">Repositories</h1>
            <p className="text-gray-400">Select a project to start syncing Pull Requests to Notion.</p>
          </div>

          <div className="relative max-w-sm w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
            <input
              type="text"
              placeholder="Search repositories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full bg-white/5 border border-white/10 rounded-xl pl-11 pr-4 py-3 text-sm focus:border-primary outline-none transition-all"
            />
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <Loader2 className="w-10 h-10 text-primary animate-spin" />
            <p className="text-gray-500 font-space uppercase tracking-widest text-xs animate-pulse">Initializing Terminal...</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredRepos.map((repo, idx) => (
              <motion.div
                key={repo.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                onClick={() => router.push(`/dashboard?owner=${repo.owner}&repo=${repo.name}`)}
                className="glass-card p-6 cursor-pointer group hover:bg-primary/5"
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="w-10 h-10 bg-white/5 rounded-lg flex items-center justify-center group-hover:bg-primary/20 transition-colors">
                    <FileText className="w-5 h-5 text-gray-400 group-hover:text-primary" />
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1 text-xs text-gray-500">
                      <Star className="w-3 h-3" /> {repo.stargazers_count}
                    </div>
                    {repo.private && (
                      <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded uppercase font-bold tracking-tighter">Private</span>
                    )}
                  </div>
                </div>

                <h3 className="text-lg font-bold mb-2 group-hover:text-primary transition-colors truncate">{repo.name}</h3>
                <p className="text-sm text-gray-500 line-clamp-2 h-10 mb-6">{repo.description || "No description provided."}</p>

                <div className="flex items-center justify-between pt-4 border-t border-white/5">
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <Clock className="w-3 h-3" /> Updated {new Date(repo.updated_at).toLocaleDateString()}
                  </div>
                  <ArrowRight className="w-4 h-4 text-gray-600 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {!loading && filteredRepos.length === 0 && (
          <div className="text-center py-32 border-2 border-dashed border-white/5 rounded-3xl">
             <p className="text-gray-500 font-space uppercase tracking-widest text-xs">No repositories found matching your search</p>
          </div>
        )}
      </div>
    </main>
  );
}
