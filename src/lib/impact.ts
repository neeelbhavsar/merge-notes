import type { PRDetail } from "./pr.ts";

export type ImpactLevel = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ImpactScore {
  level: ImpactLevel;
  score: number; // 0-100
  breakdown: {
    linesChanged: number;
    filesAffected: number;
    complexityFactor: number;
  };
}

const COMPLEX_PATTERNS = [/auth/, /security/, /middleware/, /database/, /migration/, /config/, /deploy/];
const RISKY_EXTENSIONS = ["sql", "json", "yaml", "yml", "env", "config", "tf", "Dockerfile"];

export function calculateImpactScore(pr: PRDetail): ImpactScore {
  const totalLines = pr.additions + pr.deletions;
  const filesAffected = pr.changed_files;

  // Base score from lines changed (0-40 points)
  const lineScore = Math.min(40, Math.log(totalLines + 1) * 8);

  // File count score (0-30 points)
  const fileScore = Math.min(30, filesAffected * 2);

  // Complexity factor based on file types and patterns (0-30 points)
  let complexityPoints = 0;
  for (const file of pr.files) {
    const fname = file.filename.toLowerCase();
    if (COMPLEX_PATTERNS.some((p) => p.test(fname))) complexityPoints += 4;
    const ext = fname.split(".").pop() || "";
    if (RISKY_EXTENSIONS.includes(ext)) complexityPoints += 3;
  }
  const complexityScore = Math.min(30, complexityPoints);

  const totalScore = Math.min(100, Math.round(lineScore + fileScore + complexityScore));

  let level: ImpactLevel;
  if (totalScore < 20) level = "LOW";
  else if (totalScore < 50) level = "MEDIUM";
  else if (totalScore < 80) level = "HIGH";
  else level = "CRITICAL";

  return {
    level,
    score: totalScore,
    breakdown: {
      linesChanged: totalLines,
      filesAffected,
      complexityFactor: Math.round(complexityScore),
    },
  };
}

export const IMPACT_COLORS: Record<ImpactLevel, string> = {
  LOW: "#00FF88",
  MEDIUM: "#FFD700",
  HIGH: "#FF6B35",
  CRITICAL: "#FF4757",
};

export const IMPACT_BG: Record<ImpactLevel, string> = {
  LOW: "rgba(0, 255, 136, 0.1)",
  MEDIUM: "rgba(255, 215, 0, 0.1)",
  HIGH: "rgba(255, 107, 53, 0.1)",
  CRITICAL: "rgba(255, 71, 87, 0.15)",
};
