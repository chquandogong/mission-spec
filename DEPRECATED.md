# Mission Spec is deprecated & archived

**Status:** Deprecated and archived as of **2026-06-29**. No longer maintained.
**Final version:** v1.23.0. The npm package stays installable for reference; it will receive no further updates.

---

## TL;DR

A value audit (2026-06-29) retired Mission Spec because the value it aimed to provide is now delivered by the substrate it sat on — native agent-CLI features and ordinary CI — while the tool itself generated more maintenance than code benefit. The one genuinely unique affordance (a vendor-neutral project briefing) is worth ~100 lines, not a 16k-LOC governance system.

## Why it was retired (evidence)

1. **The unique value was thin.** The whole "machine-checkable gate" reduced to four primitives — shell `exit 0`, file-exists, file-contains, and a hand-recorded verdict. No semantic verification beyond running a command you could run directly. Codex `/goal` ("completion verified by evidence") is a more capable _native_ equivalent.
2. **Even when fully authored, it wasn't run.** The only adopter (qmonster) wrote all 23 `done_when_refs` at 100% coverage and kept them in lockstep with code — yet invoked Mission Spec in _zero_ automated paths (no CI, no git hooks). The lone reference was a manual, skip-by-default script that only ever called `validate`, never `eval`.
3. **Checkable criteria duplicated native tooling.** qmonster's `done_when[0..3]` were literally `cargo build / test / clippy / fmt` — which its CI already ran harder (`--all-targets`).
4. **It generated its own maintenance.** Governance-to-code ratio ≈ **4.2 : 1**; **81%** of commits were non-implementation; every drift detector checked Mission Spec's own bookkeeping, not the user's code. `validate` even failed on the adopter's own committed ledger (`mission-history.yaml:21901`) — unnoticed, because nothing read it.
5. **The surrounding surface was commoditized.** Project-context, change-ledger, and decision-records are now covered natively by Claude Code auto-memory, Codex AGENTS.md + Memories, and Antigravity Rules + Knowledge Items — plus git.

## Use instead

| Need                                                   | Use                                                                                                |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Project context / memory                               | Claude Code auto-memory + `CLAUDE.md` / `AGENTS.md`                                                |
| Completion gates                                       | Native CI (`cargo`/`npm test`) + Codex `/goal` + Stop hooks                                        |
| Why a change happened                                  | git history + decision notes + auto-memory `MEMORY.md`                                             |
| Vendor-neutral briefing _(the one idea worth keeping)_ | Fold `generateContext()` into a ~100-line `/context` sub-command of your existing workflow tooling |

## What was good (fair credit)

The engineering quality was high — TDD throughout, 378 passing tests, trilingual docs, sigstore provenance, and genuinely clever drift detection. The failure was **target selection, not craft**: the substrate absorbed the value faster than the tool could differentiate against it. The single idea worth carrying forward is `ms-context` — one vendor-neutral briefing file is valuable precisely in multi-vendor workflows, where no individual CLI's native memory reaches across vendors.

## Notes

- v1.23.0 remains the final, functional release; tests pass and the schema validates.
- The GitHub repository is archived (read-only).
- The npm package is marked deprecated (`npm deprecate`) but stays installable for anyone referencing it.

---

## 요약 (한국어)

**상태:** 2026-06-29 부로 deprecated · 아카이브. 유지보수 종료. 최종 버전 v1.23.0 (참조용으로 npm 설치는 계속 가능, 추가 업데이트 없음).

**은퇴 사유:** mission-spec이 주려던 가치는 이미 그 아래 substrate(agent-CLI native 기능 + 평범한 CI)가 제공하고 있었고, 도구 자체는 코드 이득보다 유지보수를 더 만들어냈습니다.

- **고유 가치가 얇음** — "기계 검증" 게이트 전부가 `exit 0` / file-exists / file-contains / 손기록 verdict 4종. 의미 검증 0. Codex `/goal`이 더 능력 있는 native 대체재.
- **완벽히 작성돼도 실행 안 됨** — 유일 adopter qmonster는 `done_when_refs` 23개를 100% 작성하고도 CI·hook 어디서도 호출 안 함.
- **검증 기준이 native와 중복** — qmonster `done_when[0..3]` = `cargo build/test/clippy/fmt`, CI가 이미 더 강하게 실행.
- **자기참조 유지보수** — 거버넌스:코드 ≈ 4.2:1, 커밋 81%가 비구현, drift 감지기 전부가 자기 서식만 검사. `validate`는 adopter 자기 ledger에서 FAIL.
- **주변 표면은 native가 흡수** — context·ledger·decision은 Claude Code auto-memory / Codex Memories / Antigravity Knowledge Items + git이 커버.

**대신 쓸 것:** Claude Code auto-memory + CLAUDE.md / native CI(`cargo`/`npm test`) + Codex `/goal` / git history / (유일하게 살릴 아이디어) `ms-context` 브리핑은 기존 워크플로 도구의 `/context` sub-command(~100줄)로 흡수.

**공정한 평가:** 솜씨(TDD·378 테스트·3개국어 문서·provenance)는 높았습니다. 실패는 솜씨가 아니라 _표적 선택_ — substrate가 가치를 더 빨리 흡수했습니다.

— Dr. QUAN, 2026-06-29
