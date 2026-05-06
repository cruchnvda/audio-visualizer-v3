# Audio Visualizer v3 — Superpowers Build

You are a Claude Code agent with the Superpowers skills framework installed.

## Your Task

You have an approved design spec at `docs/superpowers/specs/2026-05-06-audio-visualizer-design.md`.

Execute the full Superpowers workflow:

1. **Read the spec** — understand what to build
2. **Write the implementation plan** following the `writing-plans` skill methodology:
   - Save to `docs/superpowers/plans/2026-05-06-audio-visualizer.md`
   - Bite-sized tasks (2-5 min each)
   - Complete code in every step
   - Exact file paths
   - TDD where appropriate
   - DRY, YAGNI
3. **Execute the plan** using subagent-driven-development methodology:
   - Implement each task
   - Self-review after each task
   - Two-stage review: spec compliance, then code quality
   - Fix any issues found
   - Commit after each task
4. **Run all tests** at the end to verify everything passes

## Key Rules from Superpowers

- Every file should have one clear responsibility
- Each task produces self-contained changes
- Write failing test first, then implement (TDD)
- Complete code in every step — no placeholders
- Self-review before reporting done
- Fix issues immediately when found in review

## Spec Compliance Review Criteria
After each task, verify:
- Did you implement everything requested? Nothing missing?
- Did you add anything NOT in the spec? Remove it.
- Did you interpret requirements correctly?

## Code Quality Review Criteria
After spec compliance passes, verify:
- One clear responsibility per file
- Error handling in all async paths
- Try/catch around APIs that can throw (source.stop(), decodeAudioData, etc.)
- No bare catches — always log errors
- Constants at top, no magic numbers
- Proper cleanup (disconnect nodes, null references)
- Accessibility (aria-labels, semantic HTML)
- Mobile considerations (44px tap targets, 16px font, gesture handling)

## Working Directory
All files go in the project root (current directory). Do NOT create subdirectories beyond what the spec requires (`audio/`, `tests/`, `docs/`).

## When Done
After all tasks are complete and tests pass, report:
- Files created
- Total lines of code
- Test results
- Any concerns or notes
