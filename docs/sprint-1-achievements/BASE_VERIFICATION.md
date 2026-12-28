# Which classroom version is approved?

Checked on December 28, 2026, against the repository on GitHub.

**Result: classroom acceptance is still pending, and the release branch received another correction today. Following your order, this branch holds planning, specification, simulation, prototypes and tests only. No application code was changed.**

| Commit | What the repository says | Usable as base? |
|---|---|---|
| `9f1722bddd315a9dd3ab03c528356fe7df68f74f` | "Independently approved by Gemini" in `HANDOFF.md` and `docs/launch/README.md` | **Yes. This branch starts here.** |
| `912717445dc37c57762bec125be385c0ddb4dcc4` | ChatGPT Work found a launch-blocking defect | No |
| `e9fe371df6287c3b75f75beb5ca44b6c7d361677` | "The retest did not approve" | No |
| `099d292854f54d5f8a61516400497342ad8d9a39` | "Not reviewed independently yet. The release stays on hold until it is." | Not yet |
| `cb5e17469e42b662781fb89f28d645cb5b56c028` | Changes documents and a rehearsal script after `099d292` | Not yet |
| `b0844a8cc0b90cf0fb7dd6665163bf3a22ca5ac0` | Corrects preparing Bell Work while a schedule change is being saved. "Not reviewed independently yet. The release stays on hold until it is." | Not yet |
| `afcb4cb5ff0452150713435bc4cc258a86dcef60` | Newest commit of the release branch, 02:59 UTC. Only documents, the code is the same as `b0844a8` | Not yet |

- The evidence is the written record in the repository. I found no tag, approval comment or separate approval document for a newer commit.
- The differences between `9f1722b` and `b0844a8` touch Bell Work times, attendance, the calendar and error pages. They do not touch achievements or the game engine.
- The prepared tests also pass on `b0844a8`; see [TEST_RESULTS.md](TEST_RESULTS.md). The work can move to the approved version without rewriting.

## What was isolated

| | |
|---|---|
| New branch | `feature/achievements-that-run-themselves` |
| Earlier preparation checkpoint `cc376b2c26323e48b913674582962dbdb776181b` | Preserved. New commits are on top of it |
| Automatic deployment | Off for this branch, in `vercel.json`. After the push GitHub showed 0 deployments and 0 workflow runs |
| January 5 release branch | Read only, not changed |
| Audit checkpoint `a98b85a689bd7f7e19593a7d532251a1d2244488` | Unchanged |
| Artwork checkpoint `f848b6fa7b5bbd34650e5821bf1208bd94931df8` | Unchanged, not part of this branch |

## What starts the implementation

One sentence from you with the exact commit, for example: "Commit `b0844a8…` is independently approved, use it as the base." The branch then moves to that commit, and the application code follows the specification here.
