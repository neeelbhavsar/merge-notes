"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import ParticlesBg from "@/components/landing/ParticlesBg";
import { FileText, Zap, ArrowRight, Layers } from "lucide-react";
import { GithubIcon as Github } from "@/components/icons/GithubIcon";

export default function LandingPage() {
  return (
    <main className="relative min-h-screen overflow-hidden">
      <ParticlesBg />

      {/* Navbar */}
      <nav className="container mx-auto px-6 py-8 flex items-center justify-between relative z-10">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 bg-gradient-to-br from-primary to-secondary rounded-lg flex items-center justify-center shadow-lg shadow-primary/20">
            <Layers className="text-white w-6 h-6" />
          </div>
          <span className="text-2xl font-black font-space tracking-tighter">Merge Notes</span>
        </div>
        <div className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-400">
          <Link href="#features" className="hover:text-white transition-colors">Features</Link>
          <Link href="#docs" className="hover:text-white transition-colors">Docs</Link>
          <Link href="/connect" className="btn-primary">Get Started</Link>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="container mx-auto px-6 pt-20 pb-32 text-center relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8 }}
        >
          <h1 className="text-5xl md:text-8xl font-black font-space mb-6 tracking-tight">
            Turn Every PR into <br />
            <span className="text-gradient">Living Documentation</span>
          </h1>
          <p className="text-lg md:text-xl text-gray-400 max-w-3xl mx-auto mb-10 leading-relaxed">
            Auto-sync GitHub Pull Requests to Notion — with change alerts, <br className="hidden md:block" />
            file diffs, and impact scores. Built for developers who love clean docs.
          </p>

          <div className="flex flex-col md:flex-row items-center justify-center gap-4">
            <Link href="/connect" className="btn-primary text-lg px-8 py-4 flex items-center gap-2">
              Start Syncing Free <ArrowRight className="w-5 h-5" />
            </Link>
            <Link href="#demo" className="glass px-8 py-4 font-semibold hover:bg-white/5 transition-all">
              Watch Demo
            </Link>
          </div>
        </motion.div>

        {/* Floating Preview Cards */}
        <div className="mt-24 grid md:grid-cols-3 gap-8 max-w-6xl mx-auto relative">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2, duration: 1 }}
            className="glass-card p-6 text-left"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                <Github className="w-4 h-4 text-primary" />
              </div>
              <span className="text-xs font-mono text-gray-500">PR #247</span>
            </div>
            <h3 className="font-bold mb-2">Auth middleware update</h3>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-[10px] bg-green-500/10 text-success px-2 py-0.5 rounded">+1,245</span>
              <span className="text-[10px] bg-red-500/10 text-error px-2 py-0.5 rounded">-89</span>
            </div>
            <div className="h-2 w-full bg-white/5 rounded-full overflow-hidden">
              <div className="h-full bg-primary w-[85%]" />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4, duration: 1 }}
            className="glass-card p-6 text-left scale-110 shadow-2xl shadow-primary/10 relative z-20"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-secondary/20 flex items-center justify-center">
                <FileText className="w-4 h-4 text-secondary" />
              </div>
              <span className="text-xs font-mono text-gray-500">Notion Sync</span>
            </div>
            <div className="space-y-2">
              <div className="h-3 w-[90%] bg-white/10 rounded" />
              <div className="h-3 w-[70%] bg-white/5 rounded" />
              <div className="h-3 w-[80%] bg-white/5 rounded" />
              <div className="pt-4 flex gap-2">
                <div className="h-6 w-16 bg-primary/20 rounded" />
                <div className="h-6 w-16 bg-secondary/20 rounded" />
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.6, duration: 1 }}
            className="glass-card p-6 text-left"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="w-8 h-8 rounded-full bg-accent/20 flex items-center justify-center">
                <Zap className="w-4 h-4 text-accent" />
              </div>
              <span className="text-xs font-mono text-gray-500">Impact Score</span>
            </div>
            <div className="text-3xl font-black font-space text-accent mb-1">CRITICAL</div>
            <div className="text-xs text-gray-500 mb-4">High Risk • 28 Files</div>
            <div className="flex gap-1">
              {[1, 2, 3, 4, 5, 6, 7].map(i => (
                <div key={i} className={`h-8 w-1.5 rounded-full ${i < 6 ? 'bg-accent' : 'bg-white/10'}`} />
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* Integrations Strip */}
      <footer className="container mx-auto px-6 py-20 border-t border-white/5 text-center">
        <p className="text-xs font-bold tracking-widest text-gray-500 uppercase mb-8">Works Seamlessly With</p>
        <div className="flex flex-wrap items-center justify-center gap-12 opacity-40 grayscale hover:grayscale-0 transition-all duration-500">
          <Github className="w-10 h-10" />
          <FileText className="w-10 h-10" />
          <Zap className="w-10 h-10" />
        </div>
      </footer>
    </main>
  );
}
