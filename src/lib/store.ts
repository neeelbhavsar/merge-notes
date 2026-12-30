"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface ConnectionState {
  githubToken: string | null;
  notionToken: string | null;
  notionDatabaseId: string | null;
  user: {
    login: string;
    avatar_url: string;
    name?: string;
  } | null;
  setGithubToken: (token: string | null) => void;
  setNotionToken: (token: string | null) => void;
  setNotionDatabaseId: (id: string | null) => void;
  setUser: (user: any) => void;
  logout: () => void;
}

export const useStore = create<ConnectionState>()(
  persist(
    (set) => ({
      githubToken: null,
      notionToken: null,
      notionDatabaseId: null,
      user: null,
      setGithubToken: (token) => set({ githubToken: token }),
      setNotionToken: (token) => set({ notionToken: token }),
      setNotionDatabaseId: (id) => set({ notionDatabaseId: id }),
      setUser: (user) => set({ user }),
      logout: () => set({ githubToken: null, notionToken: null, notionDatabaseId: null, user: null }),
    }),
    // Old project name, kept so a rename does not log people out.
    { name: "git-to-notion-storage" }
  )
);
