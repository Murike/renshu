# 0006 — Track TypeScript 5.9 while 7.x is latest

- **Status:** Accepted
- **Date:** 2026-08-09

## Context

At project start, npm's `latest` for TypeScript was 7.0.x — the native compiler rewrite — with
6.0.x also published. The toolchain here (Drizzle Kit, Vitest, `vue-tsc`, Vite) declares only
`typescript >= 5.0.0` as a peer requirement; none of it requires or advertises 7.x support.

The project is a personal learning tool whose main risk is _stalling on toolchain problems_ rather
than falling behind on compiler features. It also typechecks through `vue-tsc`, which wraps the
compiler rather than calling it plainly — the kind of integration most likely to surface
differences in a rewrite.

## Decision

Track the 5.9 line for now. Revisit once the surrounding tools advertise 7.x support explicitly.

## Consequences

- Two majors behind `latest`, deliberately and visibly, rather than accidentally.
- No exposure to compiler-rewrite differences in Vue's type-checking path.
- The upgrade, when it happens, is a version bump plus a full `typecheck` — cheap, because nothing
  in the codebase depends on version-specific behaviour.

## Revisit when

`vue-tsc` and `drizzle-kit` name a 7.x version in their peer dependencies or release notes. At that
point bump, run `npm run typecheck` and `npm run test`, and supersede this ADR.
