import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { stringify } from "yaml";
import { generateContext } from "../../src/commands/context.js";

let tempDir: string;

function writeMission(dir: string, mission: Record<string, unknown>) {
  writeFileSync(join(dir, "mission.yaml"), stringify({ mission }));
}

function writeHistory(
  dir: string,
  entries: Array<{
    semantic_version: string;
    date: string;
    done_when_delta_added?: string[];
    done_when_delta_modified?: string[];
    related_commits?: string[];
    decision?: string;
  }>,
) {
  const timeline = entries.map((e, i) => ({
    change_id: `MSC-TEST-${String(i).padStart(3, "0")}`,
    semantic_version: e.semantic_version,
    date: e.date,
    author: "test",
    change_type: "minor",
    persistence: "permanent",
    intent: "test entry",
    changes: { added: [], modified: [], removed: [] },
    done_when_delta: {
      added: e.done_when_delta_added ?? [],
      modified: e.done_when_delta_modified ?? [],
      removed: [],
    },
    impact_scope: {},
    breaking: false,
    related_commits: e.related_commits ?? [],
    decision: e.decision,
  }));
  writeFileSync(
    join(dir, "mission-history.yaml"),
    stringify({
      meta: {
        mission_id: "test",
        mission_title: "test",
        tracking_since: "2026-01-01",
        total_revisions: entries.length,
        latest_version: entries[0]?.semantic_version ?? "0.0.0",
      },
      timeline,
    }),
  );
}

beforeEach(() => {
  tempDir = mkdtempSync(join(tmpdir(), "ms-context-"));
});

afterEach(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

describe("generateContext", () => {
  it("includes mission section with goal and done_when", () => {
    writeMission(tempDir, {
      title: "Test Mission",
      goal: "Build something",
      done_when: ["done 1", "done 2"],
      version: "1.0.0",
    });
    const result = generateContext(tempDir);
    expect(result.sections).toContain("mission");
    expect(result.markdown).toContain("## Mission: Test Mission");
    expect(result.markdown).toContain("Build something");
    expect(result.markdown).toContain("- done 1");
    expect(result.markdown).toContain("- done 2");
  });

  it("includes constraints when present", () => {
    writeMission(tempDir, {
      title: "Constrained",
      goal: "test",
      done_when: ["done"],
      constraints: ["no X", "no Y"],
    });
    const result = generateContext(tempDir);
    expect(result.markdown).toContain("### Constraints");
    expect(result.markdown).toContain("- no X");
  });

  it("includes design_refs when present", () => {
    writeMission(tempDir, {
      title: "With Refs",
      goal: "test",
      done_when: ["done"],
      design_refs: {
        architecture: "docs/ARCH.md",
        api_surface: "src/index.ts",
      },
    });
    const result = generateContext(tempDir);
    expect(result.sections).toContain("design_refs");
    expect(result.markdown).toContain("## Design References");
    expect(result.markdown).toContain("`docs/ARCH.md`");
  });

  it("includes architecture registry when present", () => {
    writeMission(tempDir, {
      title: "With Arch",
      goal: "test",
      done_when: ["done"],
    });
    mkdirSync(join(tempDir, ".mission", "architecture"), { recursive: true });
    writeFileSync(
      join(tempDir, ".mission", "architecture", "ARCHITECTURE_CURRENT.yaml"),
      stringify({
        modules: [
          {
            id: "parser",
            path: "src/core/parser.ts",
            responsibility: "YAML parse",
            depends_on: ["validator"],
          },
        ],
        data_flow: { pipeline: "parse → validate → evaluate" },
      }),
    );
    const result = generateContext(tempDir);
    expect(result.sections).toContain("architecture");
    expect(result.markdown).toContain("## Architecture");
    expect(result.markdown).toContain("parser");
    expect(result.markdown).toContain("parse → validate → evaluate");
  });

  it("includes MDR summaries when decisions directory exists", () => {
    writeMission(tempDir, {
      title: "With MDR",
      goal: "test",
      done_when: ["done"],
    });
    mkdirSync(join(tempDir, ".mission", "decisions"), { recursive: true });
    writeFileSync(
      join(tempDir, ".mission", "decisions", "MDR-001-test.md"),
      "# MDR-001: Test Decision\n\nSome rationale.",
    );
    const result = generateContext(tempDir);
    expect(result.sections).toContain("decisions");
    expect(result.markdown).toContain("## Key Decisions (MDR)");
    expect(result.markdown).toContain("MDR-001: Test Decision");
  });

  it("includes API surface when API_REGISTRY exists", () => {
    writeMission(tempDir, {
      title: "With API",
      goal: "test",
      done_when: ["done"],
    });
    mkdirSync(join(tempDir, ".mission", "interfaces"), { recursive: true });
    writeFileSync(
      join(tempDir, ".mission", "interfaces", "API_REGISTRY.yaml"),
      stringify({
        public_api: {
          functions: [
            {
              name: "evaluateMission",
              signature: "(dir: string) => EvalResult",
            },
          ],
        },
      }),
    );
    const result = generateContext(tempDir);
    expect(result.sections).toContain("api");
    expect(result.markdown).toContain("## Public API");
    expect(result.markdown).toContain("evaluateMission");
  });

  it("works with minimal mission (no optional sections)", () => {
    writeMission(tempDir, {
      title: "Minimal",
      goal: "test",
      done_when: ["done"],
    });
    const result = generateContext(tempDir);
    expect(result.sections).toEqual(["mission"]);
    expect(result.markdown).toContain("## Mission: Minimal");
    expect(result.markdown).not.toContain("## Architecture");
    expect(result.markdown).not.toContain("## Public API");
  });

  it("throws when mission.yaml is missing", () => {
    expect(() => generateContext(tempDir)).toThrow();
  });

  describe("Done When claim-chain", () => {
    it("renders criterion + eval binding + recent commits", () => {
      writeMission(tempDir, {
        title: "Chain Test",
        goal: "test",
        done_when: ["ms-init returns draft", "ms-eval computes pass/fail"],
        done_when_refs: [
          { index: 0, kind: "eval-ref", value: "ms_init_functional" },
          { index: 1, kind: "eval-ref", value: "ms_eval_functional" },
        ],
        evals: [
          {
            name: "ms_init_functional",
            type: "automated",
            command: "x",
            pass_criteria: "exit 0",
          },
          {
            name: "ms_eval_functional",
            type: "automated",
            command: "y",
            pass_criteria: "exit 0",
          },
        ],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.0.0",
          date: "2026-04-01",
          done_when_delta_added: [
            "ms-init returns draft",
            "ms-eval computes pass/fail",
          ],
          related_commits: ["abc1234", "def5678"],
        },
      ]);
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("- ms-init returns draft");
      expect(result.markdown).toContain("  ↳ eval: ms_init_functional");
      expect(result.markdown).toContain("  ↳ commits: abc1234, def5678");
      expect(result.markdown).toContain("- ms-eval computes pass/fail");
      expect(result.markdown).toContain("  ↳ eval: ms_eval_functional");
      // criterion 1 must also have its commits rendered, not just criterion 0
      const commitsLineCount = (
        result.markdown.match(/  ↳ commits: abc1234, def5678/g) ?? []
      ).length;
      expect(commitsLineCount).toBe(2);
    });

    it("marks unbound criterion when done_when_refs is missing", () => {
      writeMission(tempDir, {
        title: "Unbound",
        goal: "test",
        done_when: ["bound criterion", "unbound criterion"],
        done_when_refs: [{ index: 0, kind: "eval-ref", value: "some_eval" }],
        evals: [
          {
            name: "some_eval",
            type: "automated",
            command: "x",
            pass_criteria: "exit 0",
          },
        ],
      });
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("- bound criterion");
      expect(result.markdown).toContain("  ↳ eval: some_eval");
      expect(result.markdown).toContain("- unbound criterion");
      expect(result.markdown).toContain("  ↳ eval: **(unbound)**");
    });

    it("marks criterion with no matching history entries", () => {
      writeMission(tempDir, {
        title: "No History Match",
        goal: "test",
        done_when: ["orphan criterion"],
        done_when_refs: [{ index: 0, kind: "eval-ref", value: "e1" }],
        evals: [
          {
            name: "e1",
            type: "automated",
            command: "x",
            pass_criteria: "exit 0",
          },
        ],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.0.0",
          date: "2026-04-01",
          done_when_delta_added: ["different criterion"],
          related_commits: ["aaa1111"],
        },
      ]);
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("- orphan criterion");
      expect(result.markdown).toContain(
        "  ↳ commits: **(no commits in history)**",
      );
    });

    it("marks criterion when matching entries have empty related_commits", () => {
      writeMission(tempDir, {
        title: "Empty Commits",
        goal: "test",
        done_when: ["entry-exists criterion"],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.0.0",
          date: "2026-04-01",
          done_when_delta_added: ["entry-exists criterion"],
          related_commits: [],
        },
      ]);
      const result = generateContext(tempDir);
      expect(result.markdown).toContain(
        "  ↳ commits: **(no commits in history)**",
      );
    });

    it("caps commits at 3 and appends +N more", () => {
      writeMission(tempDir, {
        title: "Cap Test",
        goal: "test",
        done_when: ["high-traffic criterion"],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.2.0",
          date: "2026-04-03",
          done_when_delta_modified: ["high-traffic criterion"],
          related_commits: ["aaa1111", "bbb2222", "ccc3333"],
        },
        {
          semantic_version: "1.1.0",
          date: "2026-04-02",
          done_when_delta_modified: ["high-traffic criterion"],
          related_commits: ["ddd4444", "eee5555"],
        },
      ]);
      const result = generateContext(tempDir);
      expect(result.markdown).toContain(
        "  ↳ commits: aaa1111, bbb2222, ccc3333 +2 more",
      );
    });

    it("orders matched entries by semantic version numerically (1.21.13 > 1.21.7)", () => {
      writeMission(tempDir, {
        title: "Semver Sort",
        goal: "test",
        done_when: ["versioned criterion"],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.21.7",
          date: "2026-04-23",
          done_when_delta_modified: ["versioned criterion"],
          related_commits: ["01d7aaa", "01d7bbb"],
        },
        {
          semantic_version: "1.21.13",
          date: "2026-04-24",
          done_when_delta_modified: ["versioned criterion"],
          related_commits: ["1e713aa"],
        },
      ]);
      const result = generateContext(tempDir);
      // 1e713aa (from v1.21.13) must come before 01d7aaa (from v1.21.7) in the rendered output
      const idxNewer = result.markdown.indexOf("1e713aa");
      const idxOlder = result.markdown.indexOf("01d7aaa");
      expect(idxNewer).toBeGreaterThan(-1);
      expect(idxOlder).toBeGreaterThan(-1);
      expect(idxNewer).toBeLessThan(idxOlder);
    });

    it("renders chain even when mission-history.yaml is absent", () => {
      writeMission(tempDir, {
        title: "No History",
        goal: "test",
        done_when: ["criterion-without-history"],
        done_when_refs: [{ index: 0, kind: "eval-ref", value: "e1" }],
        evals: [
          {
            name: "e1",
            type: "automated",
            command: "x",
            pass_criteria: "exit 0",
          },
        ],
      });
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("- criterion-without-history");
      expect(result.markdown).toContain("  ↳ eval: e1");
      expect(result.markdown).toContain(
        "  ↳ commits: **(no commits in history)**",
      );
    });

    it("emits no extra chain sub-lines for criteria beyond the list", () => {
      // done_when requires minItems:1 in schema; use a single criterion with no refs/history.
      // Verifies that chain sub-lines appear only for the declared criteria and not extra ones.
      writeMission(tempDir, {
        title: "Single Criterion",
        goal: "test",
        done_when: ["sole criterion"],
      });
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("### Done When");
      expect(result.markdown).toContain("- sole criterion");
      // Only one ↳ eval: and one ↳ commits: line — no phantom entries
      const evalLines = (result.markdown.match(/  ↳ eval:/g) ?? []).length;
      const commitLines = (result.markdown.match(/  ↳ commits:/g) ?? []).length;
      expect(evalLines).toBe(1);
      expect(commitLines).toBe(1);
    });

    it("renders identical chain twice for duplicate criterion", () => {
      writeMission(tempDir, {
        title: "Duplicate",
        goal: "test",
        done_when: ["repeated", "repeated"],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.0.0",
          date: "2026-04-01",
          done_when_delta_added: ["repeated"],
          related_commits: ["dab1111"],
        },
      ]);
      const result = generateContext(tempDir);
      const occurrences = (result.markdown.match(/↳ commits: dab1111\b/g) ?? [])
        .length;
      expect(occurrences).toBe(2);
    });

    it("matches criterion after trimming whitespace differences", () => {
      writeMission(tempDir, {
        title: "Trim",
        goal: "test",
        done_when: ["criterion-with-trim"],
      });
      writeHistory(tempDir, [
        {
          semantic_version: "1.0.0",
          date: "2026-04-01",
          done_when_delta_added: ["  criterion-with-trim  "],
          related_commits: ["0cafe11"],
        },
      ]);
      const result = generateContext(tempDir);
      expect(result.markdown).toContain("  ↳ commits: 0cafe11");
    });

    it("handles timeline entry that lacks done_when_delta (legacy entry)", () => {
      writeMission(tempDir, {
        title: "Legacy Entry",
        goal: "test",
        done_when: ["criterion-with-legacy-history"],
      });
      // Use writeHistory but inject a legacy entry: it will have done_when_delta with empty
      // arrays, which is the closest synthetic equivalent of a "legacy" entry under our schema.
      // Subject criterion is NOT in the delta, so matching yields no commits.
      writeHistory(tempDir, [
        {
          semantic_version: "0.1.0",
          date: "2026-01-01",
          // intentionally no done_when_delta_added / done_when_delta_modified
          related_commits: ["1e9ac01"],
        },
      ]);
      const result = generateContext(tempDir);
      // 1e9ac01 must NOT appear because the legacy entry doesn't claim the criterion in its delta.
      expect(result.markdown).not.toContain("1e9ac01");
      expect(result.markdown).toContain(
        "  ↳ commits: **(no commits in history)**",
      );
    });
  });
});
