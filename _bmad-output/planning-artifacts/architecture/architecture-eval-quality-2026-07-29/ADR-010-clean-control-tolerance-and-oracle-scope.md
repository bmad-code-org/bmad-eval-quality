---
id: ADR-010
title: A clean control's tolerance is declared in the policy, and a probe may be scored against its own behaviors
status: accepted
date: 2026-12-02
amends: ADR-003
---

# ADR-010: A clean control's tolerance is declared in the policy, and a probe may be scored against its own behaviors

## Status

Accepted 2026-12-02. Enforced by spine revision 10: AD-6 and AD-21 gain the clean-control tolerance and
the recorded basis line, and AD-7 and AD-21 gain the declared probe scope. Shipped in the release that
adds `ScoringPolicy.cleanControlTolerance` and `score --oracle-scope`.

## Context

Two adopter runs hit the same wall from two sides.

The first scored a language-model target over eight behaviors, eight clean controls, and eight seeded
probes at five trials each. Every seeded defect was caught in five of five trials. The clean model
answered 100 of its 105 clean case answers correctly, and five clean controls still read FAIL, each on
one false-positive trial. AD-6 makes `false-positive` a behavioral failure and AD-21 routes any
behavioral failure at or above the floor to FAIL, so a nondeterministic target had to be perfect on every
clean trial of every run. A seeded probe already reduces its trials against `catchThreshold` (AD-7). A
clean control had no counterpart, so the measurement that matters most for a model target, how often it
cries wolf, could only ever read zero or FAIL.

The second came from the harness. Running a seeded probe's trials through only the steps its own oracles
read cut one run from about 430 target calls to about 110. `score` scores every probe against every
oracle, so each oracle whose steps were deliberately not run resolved `unreached`, AD-21's evidence
condition: the verdict held at CONCERNS and the strength vector went non-comparable, so a class floor
read `does-not-meet`. The saving cost every seeded probe its verdict.

## Decision 1: `cleanControlTolerance` is an optional scoring-policy fraction

A clean control's `false-positive` outcomes stop moving the verdict when
`falsePositiveCount / validCount <= cleanControlTolerance`, where the numerator is the number of trials
carrying at least one `false-positive` and the denominator is the reducer's own `validCount`. Every
false-positive trial must have cast a valid vote; one in an unvoted or invalidating trial cannot be
weighed against the valid trials and keeps the zero tolerance. The domain is `0 <= t < 1`, because a
tolerance of every trial would leave a clean control unable to fail. The comparison is at or below,
mirroring `catchThreshold`'s strict above, and divides for the same IEEE-754 reason.

The tolerance moves the verdict and never the record. Each `false-positive` keeps its state in
`outcomes`. AD-21 gains a `recorded` row that decides no rung: its basis lines follow the deciding rung's
reasons on every rung, PASS included, one line per tolerated outcome naming the oracle, the trial, the
counts, and the tolerance. The reduction carries `cleanControl` (tolerance, false-positive trials and
count, decision) and the strength block carries the counts and the decision, so a reader of either sees
what the tolerance absorbed. `aggregate-strength` holds each recorded tolerance to the supplied policy.

It applies to clean controls alone. A false positive on a seeded probe is a contract firing on behavior
its probe did not break, and nothing about nondeterminism excuses that.

**Turned down: a tolerance per oracle.** It would let five oracles each fire once in five trials and pass
a clean control that was wrong in every trial. Counting trials measures the target's wrong answers.

**Turned down: tolerating into CONCERNS.** CONCERNS exits zero, so it would unblock the gate, but it
would also turn a measured, accepted false-positive rate into a standing condition every reader has to
re-adjudicate. The policy is where the adopter accepts the rate; the basis is where the reader sees it.

## Decision 2: a declared probe scope replaces `unreached` with out of scope

`score --oracle-scope probe` (`oracleScope: 'probe'` on `runScore`) scores the probe only against the
oracles of the behaviors it discharges: its own `behaviorId` and each seeded defect's. Every other
declared oracle resolves no state and is listed in the artifact's `oracleScope.outOfScopeOracleIds`, with
the behaviors and the scored oracles beside it. An out-of-scope oracle is not `unreached`: AD-21's
evidence condition is about a declared step the evaluator failed to produce, and these steps were never
asked for. `contract`, the default, scores every oracle as before.

The scope is derived from the probe and the contract. A caller declares that a probe is scoped and never
which oracles, so it cannot choose the oracles a probe answers to. A scope that selects no declared oracle
is refused before scoring. The scope enters neither the scoring version nor the comparability key: a
scoped and an unscoped score of one probe reduce the same designated oracle's votes, and `oracleScope`
records the difference. `aggregate-strength` refuses an artifact whose outcomes name an oracle its scope
does not score.

**Turned down: a caller-supplied oracle list.** It would let a caller drop an inconvenient oracle and
keep a PASS. Deriving the scope closes that.

**Turned down: a thirteenth outcome state.** AD-6 closes the set at twelve, and an oracle that was never
asked about has no outcome to record. Absence from `outcomes`, named in `oracleScope`, says that.

## Decision 3: both additions are optional and keep every `schemaVersion`

`ScoringPolicy.cleanControlTolerance`, `ReducedProbeOutcome.cleanControl`, `Strength.cleanControl`, and
`EvidenceArtifact.oracleScope` are optional keys, written only when the policy declares a tolerance or
the caller declares a probe scope. Their absence is the strictest reading, zero tolerance and every
oracle scored, which is what every document an earlier release wrote already means. A policy without
the field digests and scores exactly as before, and an artifact scored without either feature is byte
identical. A reader that predates the fields refuses a document carrying them as an unrecognized key,
so nothing is ever read under the wrong meaning.

AD-11 calls an added optional field a `schemaVersion` bump, and its equal-version reader would then
refuse every existing policy and artifact for a default that equals what they already say. This follows
the precedent `McpProbeObservation.exitCode` set in 4.4.0, and `artifact-registry.test.ts` lists the
four keys beside `stateResetPointers` as the optional keys whose absence keeps a document as strict as it
was. The release is a minor one.

## Consequences

- An adopter scoring a model target declares `cleanControlTolerance` and states in its own records why
  the rate is acceptable. A deterministic target keeps it absent.
- A harness that scopes a seeded probe's trials passes `--oracle-scope probe` for those probes and keeps
  the default for clean controls, whose trials run the whole plan.
- The AD-21 decision table gains a `recorded` row and documents that it decides no rung.
