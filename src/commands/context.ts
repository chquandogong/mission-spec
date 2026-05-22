// ms-context — project context prompt generation for AI agents
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import {
  loadAndValidateMission,
  type MissionDocument,
} from "../core/parser.js";
import {
  loadHistory,
  getCurrentPhase,
  getLatestEntry,
  type MissionHistory,
} from "../core/history.js";

export interface ContextResult {
  markdown: string;
  sections: string[];
}

export function generateContext(projectDir: string): ContextResult {
  const sections: string[] = [];
  const lines: string[] = [];

  // 1. Mission Contract
  const doc = loadAndValidateMission(projectDir);
  const m = doc.mission;
  lines.push("# Project Context");
  lines.push("");
  lines.push(`## Mission: ${m.title}`);
  lines.push("");
  lines.push(`**Goal:** ${m.goal.trim()}`);
  if (m.version) lines.push(`**Version:** ${m.version}`);
  if (m.author) lines.push(`**Author:** ${m.author}`);
  lines.push("");

  if (m.constraints && m.constraints.length > 0) {
    lines.push("### Constraints");
    lines.push("");
    m.constraints.forEach((c) => lines.push(`- ${c}`));
    lines.push("");
  }

  // Load history once; shared by Done When chain and Evolution Summary below.
  let history: MissionHistory | null = null;
  try {
    history = loadHistory(projectDir);
  } catch {
    history = null;
  }

  lines.push("### Done When");
  lines.push("");
  renderDoneWhenChain(m, history).forEach((l) => lines.push(l));
  lines.push("");
  sections.push("mission");

  // 2. Design Refs
  if (m.design_refs) {
    lines.push("## Design References");
    lines.push("");
    for (const [key, value] of Object.entries(m.design_refs)) {
      lines.push(`- **${key}:** \`${value}\``);
    }
    lines.push("");
    sections.push("design_refs");
  }

  // 3. History Summary (reuses history loaded above)
  if (history) {
    const phase = getCurrentPhase(history);
    const latest = getLatestEntry(history);

    lines.push("## Evolution Summary");
    lines.push("");
    if (phase) {
      lines.push(`**Current Phase:** ${phase.name} — ${phase.theme}`);
    }
    lines.push(`**Total Revisions:** ${history.meta.total_revisions}`);
    lines.push("");

    if (history.evolution_summary?.phases) {
      history.evolution_summary.phases.forEach((p) => {
        lines.push(`- **${p.name}** (${p.versions.join(", ")}): ${p.theme}`);
      });
      lines.push("");
    }

    if (latest) {
      lines.push("### Latest Change");
      lines.push("");
      lines.push(`- **Version:** ${latest.semantic_version} (${latest.date})`);
      lines.push(`- **Intent:** ${latest.intent}`);
      if (latest.decision) {
        lines.push(`- **Decision:** ${latest.decision}`);
      }
      lines.push("");
    }
    sections.push("history");
  }

  // 4. MDR Summaries
  const decisionsDir = join(projectDir, ".mission", "decisions");
  if (existsSync(decisionsDir)) {
    try {
      const files = readdirSync(decisionsDir).filter(
        (f: string) => f.startsWith("MDR-") && f.endsWith(".md"),
      );
      if (files.length > 0) {
        lines.push("## Key Decisions (MDR)");
        lines.push("");
        files.forEach((f: string) => {
          const content = readFileSync(join(decisionsDir, f), "utf-8");
          const titleMatch = content.match(/^#\s+(.+)/m);
          const title = titleMatch ? titleMatch[1] : f;
          lines.push(`- **${f}:** ${title}`);
        });
        lines.push("");
        sections.push("decisions");
      }
    } catch {
      // decisions dir read failure — skip
    }
  }

  // 5. Architecture Registry
  const archPath = join(
    projectDir,
    ".mission",
    "architecture",
    "ARCHITECTURE_CURRENT.yaml",
  );
  if (existsSync(archPath)) {
    try {
      const archData = parse(readFileSync(archPath, "utf-8")) as {
        modules?: Array<{
          id: string;
          path: string;
          responsibility: string;
          depends_on?: string[];
        }>;
        data_flow?: { pipeline?: string };
      };
      if (archData?.modules) {
        lines.push("## Architecture");
        lines.push("");
        if (archData.data_flow?.pipeline) {
          lines.push(`**Pipeline:** ${archData.data_flow.pipeline}`);
          lines.push("");
        }
        lines.push("| Module | Path | Responsibility | Depends On |");
        lines.push("|---|---|---|---|");
        archData.modules.forEach((mod) => {
          const deps = mod.depends_on?.join(", ") || "-";
          lines.push(
            `| ${mod.id} | \`${mod.path}\` | ${mod.responsibility} | ${deps} |`,
          );
        });
        lines.push("");
        sections.push("architecture");
      }
    } catch {
      // Architecture registry parse failure — skip
    }
  }

  // 6. API Surface
  const apiPath = join(
    projectDir,
    ".mission",
    "interfaces",
    "API_REGISTRY.yaml",
  );
  if (existsSync(apiPath)) {
    try {
      const apiData = parse(readFileSync(apiPath, "utf-8")) as {
        public_api?: {
          functions?: Array<{ name: string; signature: string }>;
        };
      };
      if (apiData?.public_api?.functions) {
        lines.push("## Public API");
        lines.push("");
        apiData.public_api.functions.forEach((fn) => {
          lines.push(`- \`${fn.name}${fn.signature}\``);
        });
        lines.push("");
        sections.push("api");
      }
    } catch {
      // API registry parse failure — skip
    }
  }

  lines.push("---", `*Generated by ms-context — ${new Date().toISOString()}*`);

  return {
    markdown: lines.join("\n"),
    sections,
  };
}

function compareSemverDesc(a: string, b: string): number {
  const pa = a.split(".").map((s) => parseInt(s, 10) || 0);
  const pb = b.split(".").map((s) => parseInt(s, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return db - da;
  }
  return 0;
}

function renderDoneWhenChain(
  mission: MissionDocument["mission"],
  history: MissionHistory | null,
): string[] {
  const out: string[] = [];
  const refs = mission.done_when_refs ?? [];
  const timeline = history?.timeline ?? [];

  mission.done_when.forEach((criterion, i) => {
    const ref = refs.find((r) => r.index === i);
    const evalLine =
      ref && ref.kind === "eval-ref" ? ref.value : "**(unbound)**";

    const trimmedCriterion = criterion.trim();
    const matched = timeline.filter((e) => {
      const added = (e.done_when_delta?.added ?? []).map((s) => s.trim());
      const modified = (e.done_when_delta?.modified ?? []).map((s) => s.trim());
      return (
        added.includes(trimmedCriterion) || modified.includes(trimmedCriterion)
      );
    });
    const sorted = matched.slice().sort((a, b) => {
      const sv = compareSemverDesc(a.semantic_version, b.semantic_version);
      if (sv !== 0) return sv;
      return (b.date ?? "").localeCompare(a.date ?? "");
    });

    const collected: string[] = [];
    let totalAvailable = 0;
    for (const entry of sorted) {
      const shas = entry.related_commits ?? [];
      totalAvailable += shas.length;
      for (const sha of shas) {
        if (collected.length < 3) collected.push(sha);
      }
    }
    const moreCount = totalAvailable - collected.length;

    let commitsLine: string;
    if (collected.length === 0) {
      commitsLine = "**(no commits in history)**";
    } else if (moreCount > 0) {
      commitsLine = `${collected.join(", ")} +${moreCount} more`;
    } else {
      commitsLine = collected.join(", ");
    }

    out.push(`- ${criterion}`);
    out.push(`  ↳ eval: ${evalLine}`);
    out.push(`  ↳ commits: ${commitsLine}`);
  });

  return out;
}
