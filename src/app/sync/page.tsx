"use client";

import { useStore } from "@/lib/store";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ArrowLeft, Clock, CheckCircle2, FileText, Database } from "lucide-react";

export default function SyncHistoryPage() {
  const router = useRouter();
  const { githubToken, notionToken, notionDatabaseId } = useStore();
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!notionToken || !notionDatabaseId) {
      // After a refresh the first render has no saved login yet, so ask the store itself.
      const saved = useStore.getState();
      if (!saved.notionToken || !saved.notionDatabaseId) router.push("/connect");
      return;
    }

    const fetchHistory = async () => {
      try {
        const res = await fetch(`/api/notion/connect`, {
          method: 'POST',
          body: JSON.stringify({ token: notionToken })
        });
        const data = await res.json();
        // Just as an example, fetch the last 10 items from the DB
        // In a real app, you'd have a specific activity log
        setHistory([]); // Placeholder
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, [notionToken, notionDatabaseId, router]);

  return (
    <main className="min-h-screen bg-[#0a0a0f] text-white">
      <header className="border-b border-white/5 bg-surface/30 backdrop-blur-xl sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4 flex items-center justify-between">
          <button onClick={() => router.back()} className="p-2 hover:bg-white/5 rounded-lg transition-colors flex items-center gap-2">
            <ArrowLeft className="w-5 h-5 text-gray-400" /> <span className="text-sm font-space">Back to Dashboard</span>
          </button>
          <div className="font-space font-black">Sync History</div>
        </div>
      </header>

      <div className="container mx-auto px-6 py-12">
        <h1 className="text-4xl font-black font-space mb-8">Recent Activity</h1>

        <div className="glass-card p-12 text-center flex flex-col items-center gap-6">
          <Database className="w-12 h-12 text-gray-700" />
          <p className="text-gray-500 font-space text-sm">Real-time sync history will appear here as you link PRs.</p>
          <button onClick={() => router.push("/repos")} className="btn-primary">Browse Repositories</button>
        </div>
      </div>
    </main>
  );
}
