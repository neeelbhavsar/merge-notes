"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";
import { FileText, CheckCircle2, AlertCircle, ArrowRight, Loader2, Database } from "lucide-react";
import { GithubIcon as Github } from "@/components/icons/GithubIcon";
import { motion, AnimatePresence } from "framer-motion";

export default function ConnectPage() {
  const router = useRouter();
  const { 
    githubToken, notionToken, setGithubToken, setNotionToken, setUser, 
    setNotionDatabaseId, notionDatabaseId 
  } = useStore();

  const [ghInput, setGhInput] = useState(githubToken || "");
  const [notionInput, setNotionInput] = useState(notionToken || "");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(1); // 1: GitHub, 2: Notion, 3: DB Selection, 4: Success
  const [databases, setDatabases] = useState<any[]>([]);
  const [manualDbId, setManualDbId] = useState("");
  const [showManual, setShowManual] = useState(false);

  const handleConnectGithub = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/github/connect", {
        method: "POST",
        body: JSON.stringify({ token: ghInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setGithubToken(ghInput);
      setUser(data.user);
      setStep(2);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConnectNotion = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/notion/connect", {
        method: "POST",
        body: JSON.stringify({ token: notionInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setNotionToken(notionInput);
      setDatabases(data.databases || []);
      setStep(3);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectDatabase = (dbId: string) => {
    setNotionDatabaseId(dbId);
    setStep(4);
  };

  return (
    <main className="min-h-screen bg-[#0a0a0f] flex items-center justify-center p-6 bg-[radial-gradient(circle_at_50%_50%,rgba(108,99,255,0.05)_0%,transparent_50%)]">
      <div className="max-w-md w-full">
        {/* Progress Indicator */}
        <div className="flex items-center justify-center gap-4 mb-12">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={`h-1.5 w-10 rounded-full transition-all duration-500 ${
                step >= i ? "bg-primary shadow-[0_0_10px_rgba(108,99,255,0.5)]" : "bg-white/10"
              }`}
            />
          ))}
        </div>

        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="step1"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="glass-card p-8"
            >
              <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-6">
                <Github className="text-primary w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black font-space mb-2">Connect GitHub</h1>
              <p className="text-gray-400 text-sm mb-8">
                Enter your Personal Access Token (classic) with <code className="text-primary bg-primary/5 px-1 rounded">repo</code> scope.
              </p>

              <div className="space-y-4">
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Token</label>
                  <input
                    type="password"
                    value={ghInput}
                    onChange={(e) => setGhInput(e.target.value)}
                    placeholder="ghp_xxxxxxxxxxxx"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-error text-xs bg-error/10 p-3 rounded-lg border border-error/20">
                    <AlertCircle className="w-4 h-4" /> {error}
                  </div>
                )}

                <button
                  onClick={handleConnectGithub}
                  disabled={loading || !ghInput}
                  className="w-full btn-primary flex items-center justify-center gap-2 py-3 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Verify Token"}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="step2"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="glass-card p-8"
            >
              <div className="w-12 h-12 bg-secondary/10 rounded-xl flex items-center justify-center mb-6">
                <FileText className="text-secondary w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black font-space mb-2">Connect Notion</h1>
              <p className="text-gray-400 text-sm mb-8">
                Setup your Notion integration to begin documentation.
              </p>

              <div className="space-y-6">
                <div>
                  <label className="text-xs font-bold text-gray-500 uppercase mb-2 block">Notion Internal Integration Token</label>
                  <input
                    type="password"
                    value={notionInput}
                    onChange={(e) => setNotionInput(e.target.value)}
                    placeholder="secret_xxxxxxxxxxxx"
                    className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-sm focus:border-secondary focus:ring-1 focus:ring-secondary outline-none transition-all"
                  />
                </div>

                {error && (
                  <div className="flex items-center gap-2 text-error text-xs bg-error/10 p-3 rounded-lg border border-error/20">
                    <AlertCircle className="w-4 h-4" /> {error}
                  </div>
                )}

                <button
                  onClick={handleConnectNotion}
                  disabled={loading || !notionInput}
                  className="w-full bg-secondary border-none text-black font-bold flex items-center justify-center gap-2 py-3 rounded-xl hover:shadow-[0_0_20px_rgba(0,219,233,0.4)] transition-all disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Finish Setup"}
                  <CheckCircle2 className="w-4 h-4" />
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="step3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="glass-card p-8 w-full max-w-lg"
            >
              <div className="w-12 h-12 bg-primary/10 rounded-xl flex items-center justify-center mb-6">
                <Database className="text-primary w-6 h-6" />
              </div>
              <h1 className="text-2xl font-black font-space mb-2">Select Database</h1>
              <p className="text-gray-400 text-sm mb-8">
                Choose the Notion database where you want to sync your PRs.
              </p>

              <div className="space-y-3 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                {databases.length === 0 && !showManual ? (
                  <div className="text-center py-8 glass rounded-xl border-dashed border-white/10 bg-error/5 border-error/20">
                    <p className="text-xs text-error font-bold mb-2">No databases found</p>
                    <p className="text-[10px] text-gray-500 px-4">
                      Go to your Database in Notion → <br/>
                      Click "..." → "Add Connections" → <br/>
                      Select your integration name.
                    </p>
                    <button 
                      onClick={() => setShowManual(true)}
                      className="mt-4 text-[10px] text-primary underline font-bold"
                    >
                      Enter ID Manually
                    </button>
                  </div>
                ) : showManual ? (
                   <div className="space-y-4 p-4 glass rounded-xl border-primary/20">
                      <div>
                        <label className="text-[10px] font-bold text-gray-500 uppercase mb-2 block">Database ID or URL</label>
                        <input
                          type="text"
                          value={manualDbId}
                          onChange={(e) => setManualDbId(e.target.value)}
                          placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-xs focus:border-primary focus:ring-1 focus:ring-primary outline-none transition-all"
                        />
                        <p className="text-[9px] text-gray-500 mt-2">
                          Paste the database URL, or the 32-character ID from it: <br/>
                          <code className="bg-white/5 px-1 truncate block mt-1">notion.so/workspace/DATABASE_ID?v=...</code>
                        </p>
                      </div>
                      <button 
                        onClick={() => handleSelectDatabase(manualDbId)}
                        disabled={manualDbId.length < 32}
                        className="w-full btn-primary py-2 text-xs disabled:opacity-50"
                      >
                        Use This ID
                      </button>
                      <button 
                        onClick={() => setShowManual(false)}
                        className="w-full text-[10px] text-gray-500 hover:text-white"
                      >
                        Back to Search
                      </button>
                   </div>
                ) : (
                  <>
                    {databases.map((db: any) => (
                      <button
                        key={db.id}
                        onClick={() => handleSelectDatabase(db.id)}
                        className={`w-full text-left p-4 rounded-xl border transition-all flex items-center justify-between group ${
                          notionDatabaseId === db.id ? "border-primary bg-primary/5" : "border-white/5 bg-white/5 hover:border-white/20"
                        }`}
                      >
                        <div>
                          <div className="text-sm font-bold truncate max-w-[200px]">
                            {db.title?.[0]?.plain_text || "Untitled Database"}
                          </div>
                          <div className="text-[10px] text-gray-500 font-mono">{db.id}</div>
                        </div>
                        <CheckCircle2 className={`w-4 h-4 ${notionDatabaseId === db.id ? "text-primary" : "text-gray-700 group-hover:text-gray-500"}`} />
                      </button>
                    ))}
                    <button 
                      onClick={() => setShowManual(true)}
                      className="w-full py-4 text-[10px] text-gray-500 border border-dashed border-white/5 rounded-xl hover:border-white/20 hover:text-white transition-all"
                    >
                      Can't find it? Enter ID manually
                    </button>
                  </>
                )}
              </div>

              <div className="mt-8 pt-6 border-t border-white/5 flex gap-3">
                 <button onClick={() => setStep(2)} className="flex-1 glass py-3 text-xs font-bold">Back</button>
                 <button 
                  onClick={() => setStep(4)} 
                  disabled={!notionDatabaseId}
                  className="flex-[2] btn-primary py-3 text-xs font-bold disabled:opacity-30"
                 >
                    Finish Connection
                 </button>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="step4"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card p-12 text-center"
            >
              <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-8 relative">
                <CheckCircle2 className="text-primary w-10 h-10" />
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1.5, opacity: 0 }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute inset-0 rounded-full border border-primary"
                />
              </div>
              <h1 className="text-3xl font-black font-space mb-4">You're All Set!</h1>
              <p className="text-gray-400 mb-10">
                Your GitHub and Notion accounts are now linked. Ready to start documenting your code.
              </p>

              <button
                onClick={() => router.push("/repos")}
                className="w-full btn-primary py-4 text-center block"
              >
                Go to Repositories
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
