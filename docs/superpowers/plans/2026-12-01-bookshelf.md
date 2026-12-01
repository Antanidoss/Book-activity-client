# Bookshelf Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans to implement this single scoped task.

**Goal:** Implement the approved shelf layout for the catalogue.
**Architecture:** Replace catalogue Row/Col and Card chrome with a CSS grid and article. Reuse AddActiveBook without changing its contract.
**Tech Stack:** React, TypeScript, Ant Design, CSS modules, Vitest.
**Spec:** ../specs/2026-12-01-bookshelf-design.md

## Global Constraints

Two columns on phones; four to five on wide screens. Whole covers, two-line titles, one rating, existing add flow, current colours and English labels. No new dependencies or server changes.

## Review Focus

Long titles, portrait/landscape covers, narrow action labels, zero ratings, membership updates. Test content/navigation/state automatically; inspect responsive CSS and preserve contain sizing.

## Task 1: Shelf cards

Files: allBooks/index.tsx and new index.module.css for grid; item/index.tsx and index.module.css for card; new item/index.test.tsx for behaviour; README.md for catalogue description.

Consumes GetBooksItem and AddActiveBook(bookId, onAddActiveBookSuccess). Produces the same catalogue navigation and membership update.

- [ ] Add regression tests for accessible numeric rating, links, zero ratings and membership transition. Run focused tests; new rating/status expectations must fail against old cards.
- [ ] Implement the grid and shelf card; preserve the shared add component and title/cover destinations.
- [ ] Run npm test and npm run build; expect success. Inspect diff and responsive CSS.
- [ ] Document catalogue behaviour and commit only this task's files.

Execution: user already approved implementation; proceed inline without another approval round. Worktree is F:/Projects/book-activity-bookshelf because the native handoff targets the workspace repository rather than the client repository. Existing uncommitted client/workspace edits are excluded.
