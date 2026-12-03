# Changelog

All notable changes to `eval-quality` are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

Write entries under `[Unreleased]`. `npm run release:prepare` moves them into a dated version
section when a release is cut, and the publish workflow uses that section as the GitHub Release
body.

## [Unreleased]

## [10.3.0] - 2026-12-03

### Added

- `regexRejectionsOf(expression)` on the package root: every regex operand under an expression that compile refuses, each with its path, pattern and reason. It answers before any call for an expression compile never sees, such as a probe's defect signature or a held-out plan's oracle.

### Fixed

- `compile` refuses a regex with a nested-quantifier shape (a quantified group whose contents are themselves quantified, such as `^(a+)+$` or `^(?:x\n+)?$`) as `malformed-operator-expression`, exit 4, naming the pattern and the oracle. It used to pass compile and seal, and the evaluator refused it with `budget-exhausted` only once the target had answered, so an evaluation failed after its paid calls. Compile now asks the functions `regexMatch` refuses a pattern with (source limit, ECMA-262 validity, nested quantifier, bounded subset), so a pattern compile admits is one the evaluator runs. Preflight planning applies the same refusal to each manifestation witness relation.

## [10.2.0] - 2026-12-02

### Added

- `ScoringPolicy.cleanControlTolerance`, an optional fraction in `0 <= t < 1`, the clean-control counterpart of `catchThreshold`. A clean control whose false-positive trials are at most that fraction of its valid trials (`falsePositiveCount / validCount <= cleanControlTolerance`) no longer resolves FAIL or CONCERNS for them. Every `false-positive` outcome keeps its state, and the verdict basis lists each tolerated one after the deciding rung's reasons, PASS included. The reduction and the strength block carry a `cleanControl` record with the tolerance, the false-positive trials and count, and the decision. Absent, a clean control tolerates no false positive as before, and the policy and every evidence artifact keep their bytes and their `schemaVersion`.
- `score --oracle-scope <contract|probe>`, and `oracleScope` on `runScore`. `probe` scores the probe only against the oracles of the behaviors it discharges, its own and each seeded defect's, for a harness that ran only their steps. Every other oracle is recorded in the artifact's new `oracleScope` field and resolves no state, so it no longer reads `unreached` and moves neither the verdict nor `strength.comparable`. A scope that selects no declared oracle, or an unknown value, exits `64`; the library throws the new `OracleScopeRefusal`. `contract`, the default, scores every oracle as before.
- `aggregate-strength` refuses a clean control whose recorded tolerance is not the supplied policy's, a strength block whose clean-control counts disagree with the reduction, and an `oracleScope` whose outcomes name an oracle it does not score or leave a scored oracle without an outcome in some trial.

## [10.1.3] - 2026-11-27

### Changed

- Updated the Zod runtime dependency from 4.6.6 to 4.6.7. Published schemas, the corpus, and every artifact stay byte-identical.

## [10.1.2] - 2026-11-26

### Changed

- The README's authoring discipline says how the seven rules apply to a skill that writes documents. The seven rules map to three checks, which are exclusion, negative inputs, and reading back the artifact the skill wrote, and each check names the rules it carries.

## [10.1.1] - 2026-11-23

### Fixed

- Every stderr diagnostic escapes control characters, the U+2028 and U+2029 separators and the bidirectional formatting controls in the values it carries, as usage messages already did for control characters. A `preflight` diagnostic printed `--run-id` raw, so a newline in it forged further `eval-quality:` lines. The not-JSON fault for `--record` and `--evidence` JSON-escaped the path, which left DEL and C1 controls raw and doubled a backslash; the path now appears as typed with controls and its double quotes escaped. A parse issue quoting an unrecognized key from the document printed that key raw, and a defect's stack trace printed its message raw. The emitted artifact keeps each value exactly as given. `DesignatedOracleRefusal`'s message escapes the separators and the bidirectional controls too.

## [10.1.0] - 2026-11-19

### Added

- `score --scored-at <timestamp>` pins the instant a contract waiver's `expiresAt` is tested against, so replaying an accepted baseline at the instant it was scored gives the same verdict and the same bytes after a waiver expires. The value takes the `Rfc3339Utc` rules, and a malformed one exits 64 before any input is read. Without the flag, `score` reads the system clock as before. The instant is not recorded in the evidence artifact.
- `createFixedClockAdapter(instant)` on `eval-quality/adapters`: a `ClockPort` that answers one RFC 3339 UTC instant on every read, so a library caller can pass `runScore` the instant a CLI run was pinned to. A malformed instant throws a `TypeError` at construction.

### Fixed

- A usage message escapes control characters in the values it quotes, a newline as `\n` and an escape as `\u001b`. A flag value, an unknown flag or command, a positional argument, an `--out` collision path, a path the filesystem refused or a refused `--designated-oracle` containing one used to split the message across stderr lines or pass a terminal escape through. `DesignatedOracleRefusal`'s message quotes a malformed identifier the same way, so a library caller logging it gets one line too; it used to JSON-escape the identifier, which doubled a backslash and left DEL and C1 controls raw.
- Waiver expiry compares the scoring instant and `expiresAt` at the precision they are written in. It used to truncate both to milliseconds, so a waiver expiring one microsecond after the scoring instant was treated as expired.

## [10.0.0] - 2026-11-19

### Changed

- `EvidenceArtifact` is now `schemaVersion` 5. Each `coverageGaps` entry carries a required `waiverId`, the id of the contract waiver honoured over that gap or `null`. A version-4 artifact no longer parses, and readers of evidence artifacts need this release.
- `runScore` takes a required `clock` (`ClockPort`) and reads it once for the scoring instant. The core `score` stage takes that instant as `scoredAt`, between `evaluationFault` and `designatedOracleId`. The CLI wires `createSystemClockAdapter()`.

### Fixed

- Contract waivers now apply to coverage gaps. A non-expired waiver whose `rule` matches an unsatisfied coverage gap takes that gap out of the verdict basis, so a contract whose only gaps are waived scores PASS instead of CONCERNS. The gap stays in `coverageGaps` with the waiver's id. A waiver expiring at or before the scoring instant does not apply and the gap is reinstated. `condition` is recorded and not evaluated.

## [9.0.0] - 2026-11-06

### Changed

- Regex source length is capped at 4096 UTF-16 code units and group nesting at 64 levels. Contracts exceeding these resource limits must split or simplify their patterns. The matching work counter can exhaust a budget that the previous estimate accepted. Lookahead, named captures and native legacy syntax retain their boolean semantics.

### Fixed

- Volatile array pointers resolve against the original document, including overlapping wildcards and duplicate declarations. State-reset selections retain original array indices and prune volatile descendants.
- Regex matching uses a synchronous work-budgeted interpreter. Repeated alternatives and adjacent repetitions complete or raise `budget-exhausted`. Compile documents and enforces the bounded grammar, 4096-code-unit source limit and 64-level group limit.
- CLI help explains that `--isolation-manifest` and `--evaluator-configuration` are required for a verdict. Their absence keeps exit 3.
- Sealed directions state the relation before naming compound evidence fields, correcting agreement and shortening sentences.

## [8.0.1] - 2026-11-06

### Changed

- Updated the documentation site to the BMad Core design: Archivo body text, Instrument Serif titles, IBM Plex Mono labels, light and dark palettes, compact navigation, square controls, and a shared BMad footer.
  Kept eval-quality's guides, search, navigation, and Apache-2.0 licence details.
- Included website source in automated PR reviews.

### Fixed

- Updated Zod, Vite, Vitest, Astro, and URI parsing dependencies to patched versions after the CI security audit found vulnerable pins.
  The schema publisher keeps inline roots and nullable unions, accepts matching tuple bounds emitted by Zod, and rejects conflicting bounds.
  Target-policy parsing reports each forbidden prototype key once.
  Existing UTC timestamps with minute precision remain accepted.

- **The documentation build now locks `http-cache-semantics@4.3.0` and audits its graph without the temporary advisory exception.**
  The newer dependency clears the high severity npm audit finding. The website audit continues to fail for any high or critical finding, incomplete report, or failed audit process.

## [8.0.0] - 2026-10-09

### Added

- **An operation may declare `stateResetPointers`, the response pointers that describe the fixture's state for the `state-reset` pre-flight check.**
  When the list is present, the check compares the status, the exit code, the tool error flag and the value at each listed pointer of the pruned body, so a target whose answer varies run to run, such as a live model's review, no longer fails the check on text that is not fixture state.
  `compile` refuses, as `unreachable-check-evidence`, an entry that a volatile pointer covers or that the response descriptor does not declare, since either would compare nothing.
  At run time a pointer that reaches nothing reads as absent, a body that is not json is compared whole, and an empty list compares the transport fields alone.
  The schema refuses the wildcard `*` in the list.
  When the field is absent the whole projection is compared, as before, so no existing contract changes meaning.
  The key is optional in the published eval-contract schema and `EVAL_CONTRACT_SCHEMA_VERSION` stays 7.
  It is the one key the "every declared key is required" convention exempts: absence selects the strictest comparison, so a missing key can only keep a contract as strict as it was.
  The sensitivity and manifestation witnesses never read it.
- **A path segment of exactly `*` in `volatilePointers` matches every element of an array and every key of an object at that position.**
  `"/findings/*/title"` projects the title out of every finding, however many the run returns; a wildcard as the last segment empties the array or object it ends at, and a pointer that reaches nothing prunes nothing.
  A volatile pointer written with `*` before this change compiled and pruned nothing, because the segment was read as a literal key.
  The `compile` check that refuses a relation pointer addressing a field the operation declares volatile reads the wildcard as matching any token at its position.
  A key literally named `*` has no escape: the wildcard matches it like any other key.
  The published eval-contract schema describes the wildcard on the `volatilePointers` items.

### Changed

- **BREAKING for an artifact that wrote a `*` path segment outside `volatilePointers`.**
  `DescriptorPointer`, `InteractionPointer` and `BoundElementPointer` refuse a segment of exactly `*`. A nominated success indicator, a channel-role key or a collection location that wrote one now fails with `schema-parse-failure` and a message naming `volatilePointers`. The same refusal applies to every interaction-rooted or bound-element pointer: oracle and relation operands, quantifier collections and predicates, containment targets, plan `captured` pointers and rubric criterion `evidence`, so the published eval-contract, probe and rubric schemas tighten. Inside an expression operand the parse failure reports the union's generic `Invalid input` for the pointer.
  Such a pointer addressed a key literally named `*`, which a response is unlikely to carry; a segment that contains `*` among other characters, such as `a*`, is unchanged.
  A contract may still declare a key named exactly `*`, but no pointer outside `volatilePointers` can address it, so a coverage rule that needs it reads as a gap.

## [7.2.0] - 2026-10-05

### Added

- **`eval-quality score --designated-oracle <O-id>` names the oracle a probe belongs to.**
  The flag is also the `designatedOracleId` option of `runScore` and an optional trailing parameter of the core `score` stage.
  The named oracle takes the place of the pairing derived from the probe's behavior, so it receives the probe's witness match and its state is the trial vote.
  The oracle must be listed by the probe's behavior and declared by the contract.
  Otherwise the command exits `64`, naming the flag, the oracle, the behavior and the oracles the behavior lists, before any scoring starts and with no artifact written.
  A value that is not an oracle identifier and a flag given twice exit `64` too.
  Omitting the flag keeps today's rule byte for byte: a behavior that lists exactly one oracle designates it and any other count designates none.
  Without a designation the witness reaches no oracle, and each trial's vote is the first invalidating state across the contract's oracles, else the state of the contract's first-declared oracle.
  A probe of a multi-oracle behavior is then credited only through a finding that cites the contract's first-declared oracle, which may discharge a different behavior, and a defect claimed against any other oracle of the behavior scores `caught: false`.
  `DesignatedOracleRefusal` is a new public export of the root barrel; `runScore` throws it for an unusable designation and the CLI maps it to exit `64`.
  The evidence artifact gains no field and keeps its schema version; the vote the designation selects is already in `reducedProbeOutcomes[].trialVotes`.

## [7.1.0] - 2026-10-04

### Changed

- **`success-indicator-separation` counts an oracle only when a behavior lists it.**
  The rule read every oracle the contract declares.
  An oracle that no behavior's `oracles` array names could therefore satisfy it, in both branches: the structured-response branch accepted an orphan oracle that read the success indicator beside another roled pointer, and the scalar CLI branch accepted an orphan oracle that required exit code `0` and the exact whole stdout.
  A contract could report the rule satisfied while no behavior had the evidence the rule asks for.
  Both branches now credit an oracle only when at least one behavior lists its identifier.
  A behavior that cites an identifier no oracle declares links nothing.
  `compile` still accepts a contract with an unlisted oracle, and coverage evaluation now reports `success-indicator-separation` as a gap for it until a behavior lists the oracle.
  A contract whose witnessing oracle is listed by a behavior, as every shipped example and corpus contract is, keeps its outcome.

### Fixed

- **The website advisory exception accepts the report npm gives once `http-cache-semantics` has a fixed release.**
  Release 4.3.0 of GHSA-ch52-4w7c-c8xp's package appeared on 2026-10-04.
  `npm audit` then reported the cache package alone instead of the Astro chain above it, and the CI audit refused the changed report.
  The exception now accepts either shape, still limited to that advisory and expiring 2026-10-17.

## [7.0.1] - 2026-10-04

### Changed

- **BREAKING: `compile` refuses a contract whose `permittedInterfaces` repeat a `logicalId`, under the new `duplicate-interface-identifier` code.**
  An interface's `logicalId` is half of an operation's identity, and `compile` never checked that it is unique.
  Two interfaces that shared one merged their operations into a single namespace for every stage that reads a compiled contract, every `permittedInterfaces[logicalId=X]` path a later check emitted addressed two interfaces, and `seal` faulted on the contract as an anonymous `schema-parse-failure` ("duplicate operation id within interface" when each interface declared one operation ID, "duplicate permittedInterfaces logicalId" otherwise).
  The new check runs first in `compile`, right after the stamp check, and `preflight`, which never compiles, plans from the contract and refuses it the same way. Both exit `4` as a structural failure at `EvalContract.permittedInterfaces[<later position>].logicalId`, naming the identifier and both positions.
  With interfaces A, B, A it names positions 0 and 2.
  `FAILURE_CODES`, and the `FailureCode` type derived from it, gain `duplicate-interface-identifier` as the 27th and last member, so AD-5's table order and every existing code's rank are unchanged; a caller that switches exhaustively over `FailureCode` or matches on the registry's length handles the new member.
  A contract that compiled with a repeated identifier now fails, so a caller renames the interface it repeated.

## [7.0.0] - 2026-10-03

### Changed

- **BREAKING: `score` names a stale stamp on every artifact it reads, before the artifact's shape is read.**
  `score` compared the stamp of the sealed run records and the eval contract before parsing, and parsed the isolation manifest, the evaluator configuration, the scoring policy, the preflight verdict, the private artifact manifest and the probe without comparing theirs.
  An artifact stamped for another version whose shape still fit was scored under a shape it no longer has, and one whose shape did not fit failed as an anonymous `schema-parse-failure`.
  Each of the six is now compared with the version this build reads, and `aggregate-strength` compares the scoring policy the same way.
  A mismatch exits `5` as `schema-version-mismatch` at `IsolationManifest.schemaVersion`, `EvaluatorConfiguration.schemaVersion`, `ScoringPolicy.schemaVersion`, `PreflightVerdict.schemaVersion`, `PrivateArtifactManifest.schemaVersion` or `Probe[probeId=<id>].schemaVersion`, naming the stamp and the version this build reads.
  A stale artifact that used to score now fails, so a caller restamps each artifact it assembled against an earlier build.
  A `null` isolation manifest, evaluator configuration or private manifest, and a value with no numeric stamp, behave as before: the first has nothing to compare, and the second is named by the parse.
  `preflight` reads each probe's stamp the same way, ahead of the probes' parse, so a previous-shape probe is named as `schema-version-mismatch` there too.
  The probe's own comparison inside the scoring stage is gone, since `score` now reads the stamp before the stage runs and no other caller reaches it.

## [6.0.1] - 2026-10-03

### Fixed

- A scalar CLI response with no success field now satisfies `success-indicator-separation` when one affirmative oracle names the same step's exit code and whole stdout, and its check requires exit code `0` plus exact equality or deep equality of the complete stdout string. Partial, substring, alternative, split-oracle, and violation-polarity checks continue to report the gap. Structured response checks retain their existing rule.
- The website advisory gate now recognizes GHSA-ch52-4w7c-c8xp solely in the locked Astro static build graph until 2026-10-17. It continues to fail for other high severity findings, changed dependency paths, incomplete audit reports, and failed audit processes.

## [6.0.0] - 2026-10-02

### Added

- **BREAKING: API probe requests, witnesses, and interaction plans may carry exact raw HTTP body bytes.** `ProbeRequestBody`, `ApiInputBinding.body`, and `ProbeInputBinding.body` gain `{ kind: "raw", base64, contentType }`. The encoding must be canonical RFC 4648 base64, including zero pad bits, and the content type is required. An empty `base64` string represents a zero-byte body, distinct from an absent body. The published eval-contract and probe schemas include this arm. `EVAL_CONTRACT_SCHEMA_VERSION` moves from 6 to 7 and `PROBE_SCHEMA_VERSION` moves from 5 to 6. Exhaustive TypeScript consumers of the request-body union must handle the new arm.
- **BREAKING: sealed run records require a body encoding marker on every observation.** `callInputs.bodyEncoding` is `"raw"` for exact raw bytes and `null` for every other call, so a JSON object with the same fields cannot satisfy a raw body selector. `SEALED_RUN_RECORD_SCHEMA_VERSION` moves from 7 to 8. A raw request uses `body.contentType` as its sole Content-Type declaration; a duplicate header is rejected. Derived references distinguish steps by their raw body bytes.

## [5.0.0] - 2026-10-02

### Changed

- **An operation is named by the pair of its interface and its `operationId`, so two interfaces of one contract may declare the same `operationId`.**
  An `operationId` is unique only within the interface that declares it. The engine used to read a second declaration on another interface as a collision: `compile` refused the contract with an `unreachable-check-evidence` message that said no interface declared the operation, `seal` threw, and `score` landed any observation of the shared id on the Invalid rung.
  The port messages already carried both identifiers, so the identity was lost only where a port observation becomes a sealed `Observation`.
  - **BREAKING for a sealed run record.** `Observation` gains a required `interfaceId`, the interface that declares the operation the observation exercised, and `SEALED_RUN_RECORD_SCHEMA_VERSION` moves from 6 to 7, so a version 6 record no longer parses. The value is the one the port observation already echoes. `score` now names a version 6 record as `schema-version-mismatch` before its shape is read.
  - **BREAKING for an eval contract.** `InteractionStep` gains a required `interfaceId`, an operation member of `siblingGroups` is an `{ interfaceId, operationId }` object where it was a bare identifier, and `EVAL_CONTRACT_SCHEMA_VERSION` moves from 5 to 6, so a version 5 contract no longer parses. Add `interfaceId` to each step and write each sibling-group member as a pair.
  - **BREAKING for the `PlanIndex` type.** Every lookup takes the pair: `operationOf`, `commandOperationOf`, `mcpOperationOf` and `stepsUsing` take `(interfaceId, operationId)`, `interfaceKindOf` takes the interface. Two new required members are `isOperationIdShared`, which reports an id declared on more than one interface, and `isOperationDuplicated`, which reports a pair that one interface declares more than once.
  - **BREAKING for `resolveHomeOperation`.** It returns a `HomeOperation`, `{ interfaceId, operation }`, where it returned the operation. Pass its `operation` to `qualifyProbe`. The type is exported.
  - Selection, the probe witness match, the finding map and coverage read the pair, so a step selects only the observations of its own interface, a probe signed on one interface is exercised only by that interface's observations, and an oracle that addresses the step of one interface does not satisfy the site of another.
  - An oracle or capture pointer that addresses a step whose interface does not declare its operation fails `compile` with `unreachable-check-evidence`, and the message names the operation and the interface. A step no pointer addresses is not checked. An interface that declares the operation more than once is named as doing so.
  - The derived reference in the sealed brief appends `of interface "<id>"` exactly when the contract declares that `operationId` on more than one interface. The brief of every other contract is unchanged apart from its `contractDigest`.
  - Every contract, record, brief and evidence artifact that carries a contract digest or a scoring version becomes non-comparable with its predecessors, so a stored baseline has to be scored again.
- **BREAKING: every preflight check names the interface that declares its operation.**
  `PreflightCheck` gains a required `interfaceId`, and `PREFLIGHT_VERDICT_SCHEMA_VERSION` moves from `1` to `2`.
  An operation identifier is unique only within its interface, so two `interface-present` or `input-sensitivity` checks for one operation on two interfaces were indistinguishable in the verdict, although the plan already kept them apart.
  `preflight` writes the declaring interface for a per-operation check and `null` for a check with no operation: `state-reset`, `clean-control`, and a `seeded-fault-fired` check whose defect declares no manifestation witness.
  The published `schemas/preflight-verdict.schema.json` carries the new required key, and a version 1 verdict no longer parses.

### Removed

- **BREAKING** The `operation-identifier-collision` row is removed from the AD-21 verdict ladder, together with `EvidenceIntegrityInputs.operationIdentifierCollisions`. Two interfaces declaring one `operationId` is no longer a condition, and the generated AD-21 table loses the row.

### Fixed

- **`score` and `compile` name a stale artifact stamp before parsing the artifact.**
  `runScore` parsed each sealed run record with `safeParse` and never compared its `schemaVersion`, so a record written for another version failed as an anonymous `schema-parse-failure` when its shape differed and scored silently when its shape happened to parse.
  `runScore` now reads each record's raw stamp first and throws `schema-version-mismatch` at `SealedRunRecord[trialIndex=N].schemaVersion`, naming the stamp and the version this build reads; the CLI `score` exits `5`.
  `compile` reads the eval contract's stamp ahead of `EvalContract.safeParse` the same way, so a contract stamped for another version reports `schema-version-mismatch` at `EvalContract.schemaVersion` where it used to report `schema-parse-failure` whenever its shape had moved.
  Artifacts stamped with the current versions behave as before.
  `docs/reference/cli-commands.md` counts four artifacts with an in-package version reader and four assembled by the caller.
- **`preflight` and `score` name a stale eval contract stamp before parsing the contract.**
  Both parsed the contract with `safeParse` and never compared its `schemaVersion`, so a contract written for another version failed as an anonymous `schema-parse-failure` when its shape differed, and ran silently when its shape happened to parse.
  They now read the raw stamp first and throw `schema-version-mismatch` at `EvalContract.schemaVersion`, the same fault `compile` raises, and the CLI exits `5`.

## [4.7.0] - 2026-10-01

### Added

- **`eval-quality aggregate-strength` reports the run-wide strength of the qualified probes of one run.**
  `score` covers one probe per call, so the strength vector in one evidence artifact describes that probe alone and a per-class floor could not be applied to a run.
  The command reads every per-probe `EvidenceArtifact` (`--evidence`, repeated) and the declared floors (`--floors`, a JSON object keyed by `defect`, `gameability` and `zero-action`) and mints one `StrengthAggregate`.
  The command also takes `--policy`, the scoring policy the run was scored under, and refuses an artifact whose scoring policy digest is not that policy's digest, whose `trials.declaredMinimum` is not its `minimumTrialCount`, or whose reduction used another `catchThreshold`; the aggregate takes its `minimumTrialCount` from the policy.
  Per class it reports the distinct qualified probe denominator (`eligible`), `exercised`, `caught`, the `rate`, `comparable`, and the decision against the declared floor with the reason for it.
  The rate arithmetic is the function that builds each artifact's own vector, now exported from `core/score/strength.ts` as `classStrengthOver`, so a probe's vector and the class rate it feeds are one computation.
  Clean controls and canaries stay outside every denominator. A class with no eligible probe is `null`, and a class with eligible probes and none exercised has `rate: null`.
  A class is comparable only when every eligible probe's trial set reached `minimumTrialCount` with no oracle `unreached`, by the rule `emit` applies, which both now share as `isComparable`.
  A floor is met only by a comparable class in which every eligible probe was exercised and whose rate is at or above it. A class that is non-comparable, empty, or has any unexercised probe does not meet a declared floor, and the closed reasons are `no-eligible-probe`, `not-comparable`, `no-exercised-probe`, `unexercised-probe`, and `rate-below-floor`.
  The aggregate records the engine version, read from a constant `generate:version` writes beside `VERSION`, and the digest of every artifact it read, sorts its inputs by probe, and is reproduced byte for byte by a second run over the same artifacts and floors.
  `StrengthAggregate` is the thirteenth interchange artifact, published at `schemas/strength-aggregate.schema.json`, owned by a new `aggregate` stage, with its schema version exported as `STRENGTH_AGGREGATE_SCHEMA_VERSION`.
  The library exports `aggregateStrength`, `AggregateStrengthOptions`, `StrengthAggregate`, `StrengthFloors`, `AggregationRefusal` and `AGGREGATION_REFUSAL_CODES`.
  The command exits `0` whatever the floor decisions are and records them in the artifact, since `1` and `2` belong to the verdict ladder `score` runs. It never promotes under `--strict`.
  It exits `4` and writes nothing for a set whose artifacts disagree on scoring version, evidence basis, attested inputs, policy, minimum trial count or catch threshold, or that share a probe: `strength-inputs-disagree` for artifacts that share a probe, differ in scoring version, evidence basis or attested inputs, or differ from the supplied policy in scoring policy digest, minimum trial count or catch threshold, and `strength-input-inconsistent` for an artifact whose reduction, strength vector, comparability flag, scoring version or comparability key does not follow from the evidence it carries, whose class vector sits on a clean control's outcomes, or that lists any probe as excluded.
  An input that does not parse exits `5` with `schema-parse-failure`, and an evidence artifact stamped with another `schemaVersion` exits `5` with `schema-version-mismatch`, read before the shape so a stale artifact is named as one.
  Artifacts must attest the same scoring-version inputs (AD-32). The aggregate carries them as `callerAttestedInputs` and names what it takes on trust in `aggregateAttestedInputs`: `probeClass`, read off each strength vector, and `evidenceSetCompleteness`.
  The command reads `--evidence`, `--floors` and `--policy` through the lexical scanner AD-36 puts in front of hashed artifacts, so a file that repeats an object key exits `5` with `non-canonicalizable-value`; `score` reads `--policy` the same way, and `scanJson` is exported.
  The command verifies consistency: each artifact with itself and the artifacts with each other. An artifact states no probe class beyond its own strength vector and no engine version, so a rewrite that stays consistent is not detectable from the artifact alone, and the recorded digests are what a caller that kept them at scoring time compares against.

### Changed

- **The `aggregate` stage is the third reader of AD-11's version equality and the fourth lineage writer.**
  `PIPELINE_STAGES` and `STAGE_SIGNATURES` gain `aggregate`, and `STAGE_VALUE_INPUTS` gains `strengthFloors`.
  The documentation counts of stamped and compared schema versions move with it.
- **The two aggregation refusal codes have a registry of their own.**
  AD-21 carries them in a table under its "Aggregation refusals" paragraph, disjoint from AD-5 and AD-28, and `npm run check:aggregation-registry` fails when `AGGREGATION_REFUSAL_CODES` drops, adds, or reorders one.
  The exit-code table in `--help`, the README, and the reference now reads "structural failure, or an aggregation refused for mixed or inconsistent evidence" for `4`.
- **`generate:version` writes `ENGINE_VERSION` in `src/core/version.ts` beside `VERSION`.**
  Core may not import the root barrel, so a stage that records the engine's own version reads this constant, and `check:version` and `release-prepare` hold it with the barrel and the manifest.
- **`score --policy` refuses a policy file that repeats an object key.**
  The command exits `5` with `non-canonicalizable-value`, because `policy` is in `LEXICALLY_SCANNED_INPUTS` in `src/cli/run.ts`.
  On `main`, `score` read the policy with `JSON.parse` alone and the last value won.

## [4.6.0] - 2026-10-01

### Added

- **`createCommandLineAdapter` tells a launch that is too large from a target that could not start.**
  A launch the operating system refuses for the size of its arguments and environment (Node's `E2BIG`, whether `spawn` threw it or the child emitted it) throws `RuntimeFault` with code `port-failure` and a new `portFailureReason` of `launch-too-large`, with the spawn error kept as its `cause`.
  Before, it was the same `port-failure` an `ENOENT` or `EACCES` produced.
  `RuntimeFault` gains a readonly `portFailureReason`, typed `PortFailureReason | undefined`, set only on a `port-failure` fault built with `{ portFailureReason }`; every other fault carries `undefined`, and a `reason` on a `port-failure` or a `portFailureReason` on any other code is dropped.
  `reason` is unchanged: it stays `ForbiddenTargetReason | undefined`, set on `forbidden-target` alone.
  `PORT_FAILURE_REASONS` and `PortFailureReason` export beside `FORBIDDEN_TARGET_REASONS` from the root barrel and `eval-quality/conformance`.
  Every other spawn failure keeps its generic `port-failure` with no `portFailureReason`, and `createMcpAdapter` is unchanged.

### Fixed

- **An abort that arrives synchronously inside a mechanism no longer leaves an unhandled rejection.**
  The shipped adapters' port boundary threw `aborted` before it attached a handler to the mechanism's pending call, so a mechanism that aborted its signal and then rejected raised an unhandled rejection. The handler is attached first.

## [4.5.0] - 2026-09-30

### Added

- **`parseProbeTargetPolicy` validates an HTTP target-policy mapping at runtime.**
  `eval-quality/adapters` exports it beside `parseCommandTargetPolicy` and `parseMcpTargetPolicy`, so a consumer holds its HTTP registry to the engine's own field rules.
  It returns a deep copy typed `ProbeTargetPolicy`, the policy `evaluateTarget` takes.
  A refusal throws `RuntimeFault` with code `schema-parse-failure`, `artifactPath` `ProbeTargetPolicy`, and the `ZodError` carrying every issue as its `cause`; the message lists each issue as an RFC 6901 pointer and a message.
  It refuses a `scheme` outside `http` and `https`, a `port` outside 1 to 65535, an empty `addresses` or `methods`, an `addresses` entry `parseAddress` cannot read, a negative `maxRedirects`, a ceiling below 1, and an unknown key.
  Several authorizations may name one `interfaceId`, since `evaluateTarget` tries them in declaration order.
  An own `__proto__` key is refused at the policy and at each authorization, and input whose accessors or proxy traps throw is refused under the same code.
  An empty `authorizations` array is valid and authorizes nothing.
  The Zod schema stays unexported, and `evaluateTarget` is unchanged.

### Fixed

- **A circular target-policy mapping with an own `__proto__` key is refused as a schema failure.**
  `parseCommandTargetPolicy` and `parseMcpTargetPolicy` reported such a plain object as `input could not be read`, because the `__proto__` issue they built held a live reference to the caller's object and the `ZodError` constructor then threw on the cycle.
  The issue now carries no `input`, as no issue Zod itself reports does, and the refusal lists the `__proto__` issue.

## [4.4.0] - 2026-09-30

### Added

- **A tool server that ends the session mid-call is an observation an oracle can judge.**
  `McpProbeObservation` gains an optional `exitCode`, signed on `CommandProbeObservation.exitCode`'s convention: a process a signal ended is a negative code.
  It is present only when the server's process ended the session after the `initialize` handshake and before it answered `tools/call`, and that observation carries `isError: true` and an absent `result`; the schema refuses an `exitCode` beside any other `isError` or `result`.
  `exitCode` is the launched target's exit status, the process-group leader's.
  A server a launcher started as a grandchild and that dies mid-call records the launcher's status, so a signature over a negative code reads the server's death only when the launcher is the server.
  An answered call carries no `exitCode`, and a server that answers and then exits is an answered call.
  `McpCallToolResult` on the swappable `McpMechanism` becomes `McpAnsweredCall | McpEndedSession`, so a scripted mechanism can report an ended session, and `nodeStdioMcpMechanism.callTool` returns one when the server's process closes between the handshake and the answer.
  Both types export from `eval-quality/adapters`.
  The field is optional, so it needs no `schemaVersion` bump, and no published JSON Schema changes.
- **`exit-code` is a channel of an `mcp` operation.**
  `/interactions/<step>/exit-code` on a tool call compiles, a sensitivity witness leg carries it, and a defect signature may name it as its `observableChannel`.
  It resolves to `null` on an answered call and to the signed code on an ended session, so a crash mutation on a tool server can be caught the way a command that crashes is.
  A pointer at `response-headers`, `stdout` or `stderr` on a tool call is still `unreachable-check-evidence`, and one at a written file is still `unresolved-artifact-reference`.
  In pre-flight, a control leg whose server ended the session fails the clean-control check with a note naming the exit code.

### Changed

- **`createMcpAdapter` no longer throws `port-failure` when the server exits or is ended by a signal after the handshake and before it answers `tools/call`.**
  It resolves the observation described above.
  `port-failure` stays for a server that cannot start, that ends or errors before or during the handshake, or that refuses the handshake, for a process-group watchdog killed while the server runs, and for a line on stdout that is no JSON-RPC message at any phase, valid JSON such as a structured log line included.
  `budget-exhausted` for `maxElapsedMs` and `maxOutputBytes`, and the abort error, are unchanged.

### Fixed

- **The documentation site's lockfile no longer resolves `fast-uri` and `undici` versions with high-severity advisories.**
  `website/package-lock.json` moves `fast-uri` 3.1.6 to 3.1.8 and `undici` 8.10.0 to 8.11.0, which clears the `Known-vulnerability audit` step for the website graph.
  No `package.json` range changes.

## [4.3.0] - 2026-09-26

### Added

- **`staysOnHost` says whether a connection to an address stays on the local host.**
  It exports from `eval-quality` beside `classifyAddress`, typed `(address: string) => boolean`.
  It answers `true` for IPv4 `127.0.0.0/8`, IPv6 `::1`, the `::ffff:` spelling of a `127.0.0.0/8` address, and the unspecified addresses `0.0.0.0` and `::`, and `false` for every other address and for one `parseAddress` cannot read.
  `classifyAddress` classes the NAT64 form `64:ff9b::7f00:1` and the IPv4-compatible form `::127.0.0.1` as `loopback` by their embedded address, which is right for a denial; a connection to either goes through a translator and leaves the host, so a caller asking `classifyAddress(address) === 'loopback'` whether a credential stays on the machine got the wrong answer for both.
  `classifyAddress` and every other export behave as before.

## [4.2.0] - 2026-09-25

### Added

- **A `forbidden-target` fault says which rule refused the target.**
  `RuntimeFault` gains a readonly `reason`, set on a `forbidden-target` fault a policy denial threw and `undefined` on every other fault, typed `ForbiddenTargetReason` and enumerated as `FORBIDDEN_TARGET_REASONS` on the root barrel and on `eval-quality/conformance`.
  `createCommandLineAdapter` and `createMcpAdapter` used to drop the policy decision's reason and throw only the code and a message, so a caller recording why a probe was denied had to parse prose.
  The command adapter now sets `interface-not-authorized`, `executable-not-authorized`, `subcommand-not-authorized`, or the new `environment-key-not-authorized`, which covers a declared environment key the authorization does not permit and a declared `PATH`.
  The MCP adapter sets `interface-not-authorized` or `tool-not-authorized`.
  A request of a kind the adapter does not run gets `interface-not-authorized`, the same denial as an interface no authorization names.
  The constructor takes the reason in its options object, `{ reason }` beside `cause`, and only with code `forbidden-target`; every existing call compiles unchanged, and the message and code of every fault are as before.

## [4.1.4] - 2026-09-25

### Changed

- **Observation `provenance` is described by role.**
  The `SealedRunRecord` observation's `provenance` description in `schemas/sealed-run-record.schema.json` said `baseline` meant "a pre-canned or deterministic test", which told an evaluation running a scripted plan to label every step `baseline`, and the witness match counts only `evaluator-chosen` observations, so no probe could then be exercised or witnessed.
  The description now defines `evaluator-chosen` as an action the evaluation itself performed on the probed interface, whether an agent selected it or a scripted plan did, and `baseline` as a harness baseline or a fixture set-up call the evaluation did not perform, which the witness match excludes.
  This matches what the scorer and every tutorial already do; validation and scoring are unchanged.

## [4.1.3] - 2026-09-24

### Fixed

- **`score` names the reason for an Invalid run on stderr.**
  On AD-21's Invalid rung the command exits `3` and writes no artifact, so the ladder's basis had nowhere to go and an omitted `--isolation-manifest` exited `3` with empty stdout and empty stderr.
  The command now writes one `eval-quality: invalid: <reason>` line per reason in the Invalid basis, after any qualification-failure lines, for example `eval-quality: invalid: isolation manifest violation: isolation manifest absent`.
  Every other rung is unchanged: its basis travels in the artifact's `verdictBasis` and stderr stays as it was.

## [4.1.2] - 2026-09-24

### Fixed

- **A host killed with `SIGKILL` takes the target's process group with it.** 4.1.1 started the
  target in a new session so a cap could kill everything it started, which also took it out of the
  host's process group: a `SIGKILL` to the host's group (a cancelled CI job, `timeout -s KILL`, a
  harness killing the group it started) no longer reached the target, and `SIGKILL` runs no exit
  hook, so the target ran on until its own end. Both adapters now start the target through a small
  Node watchdog in a session of its own. The watchdog starts the target as the leader of a new
  session and group, as 4.1.1 did, and holds one end of a socket pair whose other end only the host
  holds. The kernel closes the host's end however the host ends, and the watchdog then sends
  `SIGKILL` to the target's group. The watchdog is in neither group, so a target that signals its
  own group reaches what it reached before. The target's exit code, stdout, stderr, and stdin, the
  `budget-exhausted` and `AbortError` rejections, and a spawn failure's class, message, and
  properties are unchanged, and a target that exits on its own still leaves whatever it started
  running. A watchdog killed on its own takes the target's group with it, and the command-line run
  reports the target ended by `SIGKILL`. Each run starts one more Node process; `maxElapsedMs`
  counts from the target's own start, so that time is not charged to the target, and the watchdog
  gets 30 seconds of its own to start the target. Windows keeps the attached spawn, and a single
  executable application, which cannot start a Node watchdog from its own binary, keeps 4.1.1's
  detached spawn with no lifeline, so there the host's end stops the target only through
  `process.exit()` or an uncaught exception.
- **A cap or an abort leaves nothing of a target that is forking at the moment of the kill.** One
  kill to a process group can miss a child caught mid-fork: with `sh -c 'while :; do sleep 30 &
  done'` and a 150 ms cap, 4.1.1 left children running in 6 of 10 runs. The adapters and the
  watchdog now send the group `SIGKILL` again every 5 ms until it is gone, up to 100 times, in a
  single executable application too.
- **`nodeCommandMechanism` rejects with the spawn error when a spawn cannot even open its pipes.**
  With no file descriptors left, the stdin write raised a `TypeError` over the missing stream in
  place of the `EMFILE` error.
- **An elapsed budget past what one timer holds no longer caps a run at once.** A `maxElapsedMs`
  above 2147483647 overflowed `setTimeout`, which then fired after 1 ms, so a generous budget became
  an immediate `budget-exhausted`. `parseCommandTargetPolicy` now refuses such a value, as
  `parseMcpTargetPolicy` already did, and both adapters, which take their policy typed and never
  parse it, clamp the timer to 2147483647 ms.
- **`createCommandLineAdapter` keeps a multi-byte character that a chunk boundary splits.** Each
  chunk of stdout and stderr was decoded alone, so a character split across two chunks came back as
  U+FFFD replacement characters, and the cap counted the replacements' bytes. Each stream now has
  one decoder, flushed when the process ends, and `maxOutputBytes` counts the bytes the process
  wrote, so a byte that is not UTF-8 no longer counts as the three bytes of its replacement.

## [4.1.1] - 2026-09-24

### Fixed

- **`createCommandLineAdapter` kills everything its target started when a cap or an abort ends
  the run.** Exceeding `maxElapsedMs` or `maxOutputBytes` used to `SIGKILL` the direct child
  alone, so a target that launches the process doing the work (an agent runner starting a model
  CLI, `npx`, a shell wrapper) left that grandchild running, and an abort sent the direct child
  `SIGTERM` with the same result. The target now leads its own process group, and a cap or an
  abort sends `SIGKILL` to the whole group, the teardown `createMcpAdapter` already had; a target's
  own `SIGTERM` cleanup no longer runs on abort. A target that exited while another process still
  held its stdout open used to leave the run unsettled until that process exited; a cap now
  closes the adapter's end of the pipes, so the run ends with `budget-exhausted` even when that
  process escaped the group, and an abort in that window now rejects where it used to be ignored.
  A target that exits on its own with its streams closed is observed as it exited, and nothing it
  left running is touched. Both adapters now handle an abort themselves, with the same
  `AbortError` rejection spawn produced, so a signal reused across probes no longer keeps one
  listener per failed spawn. `createMcpAdapter` also closes its end of the server's pipes at
  teardown, so a server that escaped the group no longer keeps the host alive.
- **A host that exits mid-run takes the target's process group with it.** Both adapters track
  their in-flight targets and kill each group from the host's `exit` event, which covers
  `process.exit()` and an uncaught exception. Running in its own group, a target no longer receives
  a terminal's Ctrl-C, and it has no controlling terminal, so a target that opens `/dev/tty` for a
  prompt now fails there. A host that wants Ctrl-C to stop a run handles SIGINT by aborting the
  signal it passed in, or by exiting.
- **On Windows both adapters spawn the target attached.** `detached` there started the target with
  no console, so every console program it launched opened a window of its own, and Windows has no
  process group to kill. A kill reaches the direct child only, as before, and an MCP server now
  shares the host's console, so the host's Ctrl-C reaches it.

## [4.1.0] - 2026-09-24

### Added

- **`parseCommandTargetPolicy` and `parseMcpTargetPolicy` validate a target-policy mapping at
  runtime.** `eval-quality/adapters` exports them beside `createCommandLineAdapter` and
  `createMcpAdapter`, which take their policies typed and never parse them. Each returns a deep copy
  of a valid mapping. A refusal throws `RuntimeFault` with code `schema-parse-failure`,
  `artifactPath` `CommandTargetPolicy` or `McpTargetPolicy`, and the `ZodError` carrying every issue
  as its `cause`; the message lists each issue as an RFC 6901 pointer and a message. Every object is
  strict, so an unknown key is refused, an own `__proto__` key included. Input whose accessors or
  proxy traps throw is refused under the same code. The Zod schemas stay unexported.

### Fixed

- **A release checks its bumped tree against `doc-claims`.** `release-prepare` runs
  `doc-claims` against the bumped tree before committing. The release commit
  pushes with `[skip ci]` and publish.yml runs no test, so the 4.0.0 major bump reached `main` with
  the tool-use guide's route pinned to 3.0.0 and `check:doc-claims` failing. On `--on-main` a
  refusal restores the stamped files and pushes nothing; on the laptop path the bumped tree stays
  uncommitted on `release/vX.Y.Z` for the repair. The route was re-run at 4.0.0 and the pin moved.

## [4.0.0] - 2026-09-23

### Added

- **The HTTP target-policy evaluation is on the public barrel.** `evaluateTarget`,
  `classifyAddress`, `parseAddress`, `isSafeMethod`, `ADDRESS_CLASSES` and `DENIAL_REASONS` export
  from `eval-quality`, so an `EnvironmentProbePort` written for `api` delegates AD-35's allow-or-deny
  decision, address classification included, to the package. `ResolvedTarget`,
  `PolicyDecision`, `AddressClass`, `DenialReason` and `ParsedAddress` ship as type-only exports
  beside them, with `ProbeTargetPolicy` and `ProbeTargetAuthorization` type-only off `core/schemas`.
- **Probe qualification and two vocabularies join the barrel.** `qualifyProbe` exports with
  `resolveHomeOperation`, which finds the operation a probe's signature names so the declaration
  checks run, and with the `AnyOperation`, `DefectSignature` and `PermittedInterface` types they
  take. `OUTCOME_STATES` (AD-6's twelve outcome states) and `DISCIPLINE_RULES` (AD-20's seven rule
  identifiers, typed `DisciplineRule`) export beside them.

### Changed

- **`score` and `runScore` accept complete trial sets.** Repeat `--record` for each sealed trial on
  the command line, or pass a record list through the existing `runScore` option. Records retain
  their own `trialIndex` and must agree on `contractDigest`, `evaluatorConfigurationDigest`, `mode`,
  `evaluatorRecommendation`, and `runId`. A three-trial set scored under the published default
  policy now produces a comparable strength vector. Passing one record to `runScore` remains
  supported.
- **BREAKING: `EvidenceArtifact` schema version 4 separates trial evidence from reduction.**
  Detailed oracle outcomes retain their `trialIndex`. A required `reducedProbeOutcomes` field
  publishes the per-probe trial-set result used by contract strength and dominance, including the
  selected `trialVotes` and `catchThreshold` needed to recompute and verify the complete reduction.
  `trials.completedAttempts` retains the exact attempt identities, and `scoredProbeId` independently
  binds a reduction when a probe has no oracle outcomes. Detailed and reduced outcomes both retain
  the scored probe behavior's declared severity for severity-floor comparison.

## [3.4.0] - 2026-09-16

### Added

- **`dated.claims` entries settled by `read` can pin what was read.** A `read` claim may carry
  one optional `asOf` object: a normalized-content sha256 of the file a person actually read, with
  an optional `subject` naming that file when it is not the page carrying the sentence. The
  `doc-claims` gate fails when the pinned content changes. The pin is refused on a claim a predicate
  settles, since the predicate already re-runs, and two entries sharing a `file` and `key` are
  refused. Outside a fenced block the hash trims trailing whitespace, collapses inner whitespace and
  blank-line runs, and reads leading indentation as nesting depth, so a reindent does not read as
  drift and un-nesting does. A fenced block is hashed exactly, apart from normalized line endings.
  `npm run hash:doc-claim-subject` computes the pin (#142).

## [3.3.0] - 2026-09-16

### Added

- **The evaluator is on the public barrel.** `resolveCheck`, `makeResolveOperand`,
  `makePointerDenotesCollection`, `referenceSetKeysOf` and the `ABSENT` sentinel export from
  `eval-quality`, reachable by `require('eval-quality')` as well as by import, so a consumer that
  resolves a check itself no longer has to reach into `dist/core/`. `ResolveOperand`,
  `PointerDenotesCollection`, `ReferenceSetKeys`, `ResolvedValue` and `PlanIndex` ship as type-only
  exports beside them, and `Expression`, `Operand`, `CheckResolutionValue`, `Observation` and
  `JsonValue` ship type-only off `core/schemas` directly.

### Fixed

- **`dependency-direction` no longer flags a `require` method or a member call as a CommonJS
  require site.** The method shorthand `{ require(name) { ... } }` and a member call such as
  `sandbox.require('fs')` or `mock?.require('fs')` pass under `commonjs: "forbid"`; a real
  `require('x')` call, including one inside a condition, a ternary, or a `switch` `case`/`default`
  label, still violates.

### Changed

- **The two source-scanning gates now refuse by name when the installed TypeScript cannot run
  them**, instead of rethrowing a raw `ERR_PACKAGE_PATH_NOT_EXPORTED` stack. `dependency-direction`
  and `field-ownership` read TypeScript's scanner at `typescript/unstable/ast`, a subpath TypeScript
  7 ships and TypeScript 5 does not; both gates now name the installed version and the version the
  scanner ships from when the subpath is missing, and name the specific `SyntaxKind` member when the
  subpath is present but a member either gate reads is not. The optional peer range stays `>=5.7.0`.

## [3.2.0] - 2026-09-16

### Added

- **The three documentation gates are published**, which completes `eval-quality-gates` at eight.
  `doc-invocations` runs every fenced command in the pages you name against the binary you name and
  compares the exit code with what the page claims, including the diagnostic a page transcribes
  beside a declared-exit fence. `doc-counts` computes every hand-written count from the thing it
  counts and compares it against the numeral, as a word or as digits. `doc-claims` holds the prose
  claims that are neither a number nor a command: citations that resolve and stay anchored, backticked
  identifiers your tree declares, transcribed lists, named codes, worked JSON blocks, an accepted and
  refused vocabulary, time-sensitive claims registered with how each is settled, and transcriptions
  that stay byte-exact.
- **A configuration can name a value it cannot spell.** A source is a module path, an export name, an
  optional property path, and what to take from it. The gate imports the module and reads the value,
  which keeps a derived count a computation in code you can test instead of a number in a
  configuration file that a hand keeps in step. Reading a module means running it, and the published
  page says so.
- **`lockfile-age` reads a publication cache.** `cache` names a JSON file mapping `name@version` to a
  publication timestamp, an RFC3339 date-time; a looser string is refused. A publication time is
  fixed the moment it happens and the gate's predicate is monotone in time, so the cache carries no
  staleness bound: an entry it holds is used with no request, an entry it does not is fetched, and a
  fetch that fails still fails the gate. `npm run generate:lockfile-age-cache` is the only writer, and
  it now reports every entry it could not cache and why. Running this repository's own two lockfiles
  now takes no network call at all.

- **The lockfile-age gate takes exclusions by name.** `exclude` in the `lockfile-age` section is the
  counterpart of npm's `min-release-age-exclude`, for a package you pin exactly and adopt on release
  day: one row per package exempt from the window and from the registry fetch. A row names the
  package, the lockfiles it is exempt in, and a reason, which is printed beside the entry. The name
  is held to npm's charset, so a version literal is refused at exit 64, and a row that reaches no
  entry in a lockfile it names is refused the same way once the run would otherwise have passed. An
  excluded entry is still held to the resolved-URL check, the one that requires an entry's `resolved`
  to be its own tarball on the npm registry; it is printed as excluded on every run, and it still
  counts among the entries scanned.
- **The licences gate reads an undeclared licence by evidence.** `undeclared` in the `licences`
  section takes rows for entries whose manifest carries no licence field, so the lockfile records
  none: each names the package prefix, the one identifier the entry is read as, the evidence for that
  reading, and the reason the field is missing. The identifier is held against the allowlist by the
  rule every declared one is held by, so a row cannot admit what the allowlist refuses, and a row
  reaches only an entry that declares nothing. An entry admitted this way is printed as read by
  evidence, with its evidence and its reason, and an undeclared entry with no row fails, saying it
  declares no licence. A row that reaches no undeclared entry in a lockfile it names is refused at
  exit 64 once the run would otherwise have passed, so a reading outlives its need by one run.
  `zod-to-ts@1.2.0`, transitive through Astro 5, is the case: its `package.json` carries no
  `license` field while the same tarball ships an MIT `LICENSE` beside it, and no allowlist, policy
  or tolerance could admit it.

### Changed

- **`check:doc-invocations`, `check:doc-counts` and `check:doc-claims` run through the published
  binary**, the way `check:licences` and the three scanner gates already did, so this repository is
  held by the artifact it ships.
- **The invocation gate refuses an absent build rather than skipping it.** It used to print a line and
  exit 0 when `dist/` was not there, which is a pass over nothing; it now exits 64 naming the entry. A
  run that matched no spelling at all refuses for the same reason, because a mistyped spelling reads
  every page, extracts no command, and reports a clean pass.
- **A documentation class that examined nothing is a failure.** `doc-claims`'s citations, symbols,
  codes and vocabulary classes scan rather than enumerate, so each could have reported a count of zero
  and exited 0. A typo in the configured pattern or an export that stopped matching now refuses by
  name instead of switching the class off quietly.
- **The scanned-path declaration and its walk moved to `scripts/scanned-paths.ts`**, from
  `scripts/package-boundary.ts`, which had recorded that a third gate needing them was the point at
  which they earned a module of their own. Nothing about the `package-boundary` or `field-ownership`
  sections changes.

## [3.1.0] - 2026-09-15

### Added

- **The schema versions and the dominance comparison are on the barrel.** `PROBE_SCHEMA_VERSION` and
  `EVAL_CONTRACT_SCHEMA_VERSION` import from `eval-quality`, each declared as the literal integer, so
  a caller comparing an artifact's `schemaVersion` narrows on it and states the version this build
  reads by importing the number. AD-11 puts the equality comparison on whoever reads the artifact and
  `exports` carries no wildcard, so until now satisfying that rule meant copying the number into your
  own source.
- **`compareDominance` imports from `eval-quality`**, with `DOMINANCE_RELATIONS`, `SEVERITY_LEVELS`,
  and the types `ComparableResult`, `DominanceRelationValue` and `Severity`. AD-7's four-valued
  relation over two scored results was implemented and tested and reachable from no entry point.
  `Severity` ships as a type-only export, so no Zod schema becomes reachable from the barrel.
- **Eight more schema versions import from `eval-quality`**, each declared as the literal integer:
  `SEALED_EVALUATOR_BRIEF_SCHEMA_VERSION`, `EVIDENCE_ARTIFACT_SCHEMA_VERSION` and
  `PREFLIGHT_VERDICT_SCHEMA_VERSION` for the three artifacts this package stamps, and
  `SEALED_RUN_RECORD_SCHEMA_VERSION`, `ISOLATION_MANIFEST_SCHEMA_VERSION`,
  `EVALUATOR_CONFIGURATION_SCHEMA_VERSION`, `SCORING_POLICY_SCHEMA_VERSION` and
  `PRIVATE_ARTIFACT_MANIFEST_SCHEMA_VERSION` for the five you assemble and `score` validates. The
  three stamped versions were bare integers inside `seal`, `emit` and `preflight`, and the five
  caller-produced ones existed in `src/` only as prose in a schema description, so a caller
  assembling a record transcribed the number and one transcribed it wrong. Ten of the twelve
  artifacts now carry a version constant. `artifact-reference` carries no lineage at all, and a
  rubric carries a `schemaVersion` that no constant here states: this package never parses a
  standalone rubric, and the eval contract embeds `RubricBody`, the body without lineage.
- **`npm run check:version`**, a gate inside `npm run validate` that fails when `VERSION` in
  `src/index.ts` and `version` in `package.json` disagree. It reads the two source files, so it needs
  no build; the case that held this before reads `dist/` and skips when none has run.
  `npm run generate:version` writes the number from the manifest, and `scripts/release-prepare.mjs`
  calls it, so the substitution is spelled in one place.
- **A second binary, `eval-quality-gates`, runs the package's repository gates against your own
  trees.** Five gates ship with it, and the three that read a source tree have their own entries
  below. `lockfile-age` audits every entry of every lockfile you name
  against its real publication timestamp on the npm registry, and fails on an entry published inside
  your window, on metadata it could not fetch, and on an entry that does not resolve to the npm
  registry at all. `licences` holds every locked entry's licence expression against an allowlist of
  identifiers you declare, evaluating `OR`, `AND` and parentheses, and reports the shortest chain of
  require-names to any entry outside it. Both were internal to this repository and reached no
  consumer, because `files` carries `dist` and the gates were emitted nowhere.
- **The gates are configured by one JSON file in your repository.** `eval-quality.config.json` at
  your repository root, or any path you give to `--config`, keyed by gate name and validated by a
  published Zod schema. It carries only the gates you have adopted: configuring a gate is what opts
  into it, and a gate you invoke with no section for it refuses by name with no fallback to this
  package's own values. Two of its settings stay out of the class a hand maintains in step with
  something else: the age threshold is a duration, and the allowlist takes licence identifiers
  whose charset refuses a package-and-version pin. Every path a section names is relative to the
  configuration file. `docs/how-to/run-the-gates-on-your-repository.md` is the page for it.
- **`dependency-direction` holds every import in the trees you name against a layer graph you
  declare.** Imports, re-exports, dynamic imports and triple-slash reference directives are all
  edges. You declare the roots to walk, an ordered list of layers with what each may import, what
  each may reach outside your trees, per-file exemptions naming one module and one binding, and the
  layers that have to stay pure, where `await`, an async function, `new Date` and the ambient reads
  you list are refused. `reportOnly` prints the violations and exits `0`, so a repository can learn
  the size of the fix before committing to it; the run still prints its count and still refuses at
  `64` when a declared root yielded no files, so a green report-only run always carries a number.
  This repository's own layer graph lived in code as eight literal prefix tests, a `switch` per
  source layer and three hard-coded special cases; it is now this repository's own section of
  `eval-quality.config.json`, read the way any consumer's is.
- **`package-boundary` holds every line your package would publish against patterns you declare.**
  The scanned set is yours: directories to walk or single files to read, each with its own extension
  filter, plus the manifest fields a registry publishes verbatim. What you leave out is exempt, and
  omission is the only exemption there is. The patterns are an ordered array of named regular
  expressions carrying a reason apiece, and the first one to match a logical line is the one the line
  is reported under. A run of consecutive comment lines is matched as one line, in both the
  space-joined and the tight join, so a reference wrapped at a hyphen is still caught.
- **`field-ownership` fails on a write to a field you own from a module you did not declare, and on
  a declared module that writes none of the fields it is named for.** You declare the fields, the
  path prefixes where declaring them is always allowed, the modules permitted to write them, and the
  helper identifiers that write them on a caller's behalf. The gate knows nothing about what the
  fields mean, so an identifier only a factory may assign, a timestamp one repository layer owns and
  a tenant marker written only where a request was authorized are all the same rule; a repository
  with no provenance concept at all is the ordinary case for it.
- **`typescript` is an optional peer dependency.** `dependency-direction` and `field-ownership` read
  your source through the TypeScript package's own scanner. Neither reaches it on any load path:
  each probes it by name and refuses at exit `64` naming the dependency and itself, so a repository
  that adopted only the other three installs nothing and is never left wondering which of its gates
  is complaining.
- **This repository runs its own layer, boundary and field-ownership gates through the published
  binary.** `npm run check:layers`, `npm run check:boundary` and `npm run check:lineage` invoke
  `eval-quality-gates` over this repository's own `eval-quality.config.json`, so the package is held
  by the mechanism it ships rather than by a second copy of it.

## [3.0.0] - 2026-09-10

### Changed

- **A probe's `schemaVersion` has a reader.** AD-11 says a reader "accepts an equal `schemaVersion`
  only and throws `schema-version-mismatch` outside that", and `lineage.ts` keeps the field a plain
  integer so the fault is named rather than anonymous, which puts the comparison on whoever reads the
  artifact. `compile` performed it for the eval contract and nothing performed it for a probe, so a
  probe stamped for a version whose defect signature grammar this build does not read planned a
  pre-flight and scored a run whenever its bytes happened to still fit. Both core stages that read a
  probe now compare its stamp against `PROBE_SCHEMA_VERSION`, each at the top of its own stage
  function: `planPreflight` reads every probe in its input before it plans a leg, and `score` reads
  its one probe before it seals it. `PROBE_SCHEMA_VERSION` ships from
  `src/core/schemas/probe.ts` as the single place the number is written, where it was a literal in
  three places that could disagree in silence.
  - **BREAKING for a caller holding a probe stamped for another version.** A probe whose
    `schemaVersion` is anything but 5 now leaves `preflight` and `score` as a
    `schema-version-mismatch` runtime fault, exit `5`, with an artifact path naming the probe. It
    previously planned and scored if its bytes fit. Stamp the probe 5 after migrating it; the 2.0.0
    entries below say what version 5 changed. A probe already stamped 5 is unaffected, and no
    artifact `schemaVersion` moved for this change.
  - A rejected probe stays a domain outcome. `unqualified-probe-in-sealed-set` still reports a probe
    the qualification gate refuses, through the verdict ladder rather than as a fault. A stale stamp
    is not that: the gate that would report it reads the grammar the stamp names, so the comparison
    runs ahead of sealing.
  - The probe stamp travels into no output, so nothing recomputes. The evidence artifact carries
    `probeId` and the admitted probe identifiers, and no digest in `ScoringVersionInputs` reads the
    probe, so a score computed before this change and one computed after stay comparable.

## [2.0.0] - 2026-09-10

### Added

- **A command authorization bounds the environment keys a call may carry.**
  `CommandTargetAuthorization` gains `permittedEnvironmentKeys`, and
  `createCommandLineAdapter` refuses a request declaring a key the authorization does not name,
  throwing `forbidden-target` before any process spawns. Every other command channel was already
  default-deny under AD-35: the executable against `target`, the subcommand path against
  `permittedSubcommandPaths`, the artifact identifiers against `artifacts`. The environment channel
  was default-allow, which meant the contract author decided alone what the process carried while
  the operator's mapping had no say. An empty array permits no declared key. `PATH` cannot be
  permitted at all: `target` may be a bare command name, and the child environment is what resolves
  it, so a permitted `PATH` would hand executable selection to the contract author. The adapter
  refuses a declared `PATH` itself, ahead of the allowlist and case-insensitively, because nothing
  in this package parses a `CommandTargetPolicy`; the schema refuses it too, which turns the
  operator's mistake into a parse error for a caller who does parse. The refusal covers executable
  selection alone, so a key that injects into the chosen binary, `LD_PRELOAD` or `NODE_OPTIONS`, is
  kept out by the allowlist like any other. The adapter's
  own `PATH` still reaches the child, from the process the mapping launched under AD-18. The `mcp`
  mechanism has nothing equivalent: `McpProbeRequest` declares no environment channel, and
  `McpTargetAuthorization.serverEnvironment` is the environment the adapter launches its server
  with, which is authorization material.
  - **BREAKING for a command probe request.** `CommandProbeRequest.channels.environment` is keyed by
    `EnvironmentKeyName` (`/^[A-Za-z_][A-Za-z0-9_]*$/`) where it was keyed by any non-empty string.
    At this boundary a key becomes a real variable on a real process, and a plain-text key is a
    smuggling channel: `A=B` reaches the child as a variable `A` carrying `B=` in front of the
    declared value, past anyone reading the mapping, and a key holding a NUL fails the spawn as a
    `port-failure` rather than a denial. The contract side keeps `KeyName`, since AD-19's channel
    shapes are one grammar across every channel, so a contract declaring a malformed environment key
    compiles and fails at the port boundary with `schema-parse-failure`. No published artifact schema
    moved: the port messages are not interchange artifacts.
  - **BREAKING for a caller that builds a `CommandTargetPolicy`.** `permittedEnvironmentKeys` is
    required, like every other field on the authorization, so an existing mapping fails the
    typecheck and, at runtime, `CommandTargetPolicy.parse`. Add the field naming the keys your
    contracts declare, or `[]` to carry none. A required field with no default is what keeps an
    omitted allowlist from reading as "permit everything", which is the failure this change closes.
  - **BREAKING for a published conformance count.** `CONFORMANCE_OUTCOME_COUNTS['command-probe']`
    moves from 15 to 16, and the `cli` arm gains a tenth assertion,
    `command/deny-unauthorized-environment-key`, which pins that the refusal happens with zero
    underlying calls. A subject presenting for the `cli` arm now supplies
    `unauthorizedEnvironmentKeyRequest`: a request authorized in every other respect, declaring one
    key its authorization omits. A `CommandProbeSubject` without it fails the typecheck.

- **`compile` and `preflight` accept a third interface kind.** A contract declaring `mcp` compiles
  under every discipline rule and plans a pre-flight whose legs are tool-call requests, where 1.4.2
  refused it at both gates. The code no longer fires for that kind, so a caller who branched on
  `unsupported-interface-kind` to detect an `mcp` contract reads the declared kind. `web` still
  fails at both gates with the same code and the same artifact path, and both gates now read one
  exported tuple, so what compiles and what pre-flights cannot disagree. The probe-side gate opened
  separately and reads the same tuple; the `mcp` qualification entry under **Changed** carries it. No
  artifact `schemaVersion` moved for this change.
  - **BREAKING for an environment-probe adapter.** `ProbeRequest` gains a third member,
    `McpProbeRequest`, carrying the correlation triple, the published tool name, and the `arguments`
    channel. An implementation typed against the two-member union stops satisfying the port's
    parameter type and fails the typecheck at the boundary, and one that switches on `request.kind`
    over `api` and `cli` is no longer total. That is the same class of break the 1.3.0 widening of
    both port unions disclosed. `ProbeObservation` took its own third member in the same
    `[Unreleased]` block; the reference MCP adapter entry below carries it.

- **The conformance suite certifies a tool-call adapter.** `runMcpProbeConformance` and the
  `McpProbeSubject` type ship on `eval-quality/conformance`, beside the two arms already there. The
  arm is fourteen outcomes: the six shared assertions plus eight of its own, over an authorized tool
  call reaching its server and being observed, the two denials AD-35 asks a tool-server mapping for
  (an interface no authorization names, a tool outside the authorized list, each proven to refuse
  before a server process starts), a tool-reported error read as an observation rather than a fault,
  a declared argument proven to reach the tool byte for byte across the JSON-RPC frame, the
  structured result carried on the channel the operation's descriptor describes, and both caps.
  `CONFORMANCE_OUTCOME_COUNTS` gains `'mcp-probe': 14`. A new arm adds an entry and moves no other;
  the `command-probe` count moved in this same block for its own reason, and the environment-key
  entry below carries it. The four counts this block leaves alone are restated so a reader can check
  rather than assume: `corpus` 6, `clock` 6, `file-system` 12, `environment-probe` 19.
  - **BREAKING for a caller that enumerates the ports.** `ConformancePort` gains `'mcp-probe'` as a
    sixth member, so a `switch` or a `Record<ConformancePort, ...>` written over the five is no
    longer total and fails the typecheck. Nothing else about the type moved, and no report a caller
    already holds changes shape.

- **The development corpus ships a tool-server contract, and a new gate holds the counts that
  describe it.** `corpus/dev/contracts/notes-tool-server.json` declares an `mcp` interface with two
  published tools, a structured-result descriptor and a sensitivity witness on each, a type-violating
  step per tool, and a captured argument, so the kind this release opened has a readable worked
  example. It compiles clean, so the set of corpus contracts that fail by
  design is unchanged, and `corpus/dev/index.json` names the new file with the digest of its bytes.
  The published pages stating what the corpus holds move with it.
  - **For a caller who attests a digest over the published corpus.** `--corpus-digest` is
    caller-attested and no artifact in the pipeline carries it, so nothing recomputes on its own. A
    caller who digests `corpus/dev/` as their corpus attests a different value here than on 1.4.2,
    and the scoring version computed from it moves with that value, so a score computed before this
    release and one computed after are not comparable on that input. A caller attesting a digest
    over their own corpus is unaffected.
  - `npm run validate` gains a step, `check:doc-counts`, which computes every published corpus
    count, reference-adapter count and per-port conformance count from its own source, renders it
    the way the page spells it, and fails on a page that disagrees or on a pattern that has stopped
    matching. It reads committed markdown and rewrites nothing.

- **A reference adapter answers a tool call, and `ProbeObservation` has a third member.**
  `createMcpAdapter` and `nodeStdioMcpMechanism` ship on `eval-quality/adapters`, and
  `McpTargetPolicy` and `McpTargetAuthorization` ship on `eval-quality/conformance`. The adapter
  implements `EnvironmentProbePort` for the `mcp` mechanism over MCP's stdio transport only: it
  launches the tool server as a child process and opens no socket, so AD-2's rule that the package
  performs no network I/O is unchanged and a server behind a URL still needs a caller-written
  adapter. An `McpTargetPolicy` names the interfaces and the tools it permits and denies everything
  else before a server process starts. A pre-flight over an `mcp` contract now runs end to end.
  - **BREAKING for an environment-probe adapter.** `ProbeObservation` gains a third member,
    `McpProbeObservation`, carrying the correlation triple, the envelope's `isError` flag, and the
    structured result. An implementation typed against the two-member union still satisfies the
    port's return type, but a consumer that switches on `observation.kind` over `api` and `cli` is
    no longer total, which is the same class of break the 1.3.0 widening of both port unions
    disclosed. In sealed evidence an `mcp` observation writes its structured result on
    `responseBody`, `isError` on `responseStatus` as `1` for a reported error and `0` otherwise, and
    `responseHeaders` as `null`. No artifact `schemaVersion` moved for this change.
  - **BREAKING for a stored `PreflightVerdict` and for run comparability.** AD-11's projection gains
    a `toolError` field, so that a pre-flight can tell two legs apart when one reported a tool error
    and the other did not. The projection is what `fixtureDigest` digests, so every verdict's
    `fixtureDigest` changes value, including verdicts over unchanged `api` and `cli` contracts, and
    `scoringVersion` changes with it because the fixture digest is one of its inputs. Re-run a
    pre-flight to mint a verdict on this version; a verdict produced by 1.4.2 and one produced now
    describe the same fixture and carry different digests. `comparabilityKey` is unaffected, since it
    digests the scoring policy and the probe identifiers alone.

- **A second end-to-end chain is committed, and it scores a seeded defect against a skill
  contract.** `_bmad-output/worked-examples/skill-defect/` holds six files, the compiled contract,
  the sealed brief, the probe, the pre-flight verdict, the sealed run record and the evidence
  artifact, each produced by running the shipped stages over authored inputs. It is built by
  `npm run generate:worked-example` and compared byte for byte by `npm run check:worked-example`,
  the same two scripts the first chain rides, so neither `package.json` nor `validate`'s step count
  moved. The contract it scores is `checklist-selection`, the same object the tarball publishes at
  `corpus/dev/contracts/checklist-selection.json`, so hashing the published bytes with the trailing
  newline stripped reproduces the `contractDigest` the run record carries. `strength.vector.defect`
  reads `{"caught": 1, "exercised": 1, "rate": 1}`, which is a number the published skill-behavior
  guide reported as `null`; the vector covers one completed trial against a declared minimum of 3,
  so `strength.comparable` is `false` and the note names the shortfall. The chain calls
  `preflightFromObservations`, so its verdict is that stage's own return value rather than an
  authored literal. No artifact `schemaVersion` moved for this change.

- **A published contract carries a captured step binding and a fixture reset, and a third end-to-end
  chain scores it.** `corpus/dev/contracts/captured-read-back.json` is the first contract the tarball
  publishes on the `api` kind whose plan binds a step to a value the run captured from an earlier
  response, and the first on that kind declaring a `fixtureReset`. Its `read-back` step takes its
  `path` parameter `id` from `/interactions/create/response-body/id`, which the write's own operation
  also declares volatile, so the pre-flight projection prunes that field while the capture still
  resolves it off the raw observation. The reset names a third operation, so the four-leg control
  branch runs `get-thing`, `create-thing`, `reset-things`, `get-thing` rather than reusing one
  operation for the mutation and the restoration. `_bmad-output/worked-examples/workflow-capture/`
  holds six files, the compiled contract, the sealed brief, the probe, the pre-flight verdict, the
  sealed run record and the evidence artifact, each produced by running the shipped stages over
  authored inputs. It is built by `npm run generate:worked-example` and compared byte for byte by
  `npm run check:worked-example`, so neither `package.json` nor `validate`'s step count moved. Its
  verdict is `preflightFromObservations`' own return value, so the `state-reset` and `clean-control`
  rows it carries are the shipped reducer's answers over legs the shipped planner planned.
  `strength.vector.defect` reads `{"caught": 1, "exercised": 1, "rate": 1}` over one completed trial
  against a declared minimum of 3, so `strength.comparable` is `false` and the note names the
  shortfall. The published corpus grows to twenty-four contracts, twenty-one of which compile. No
  artifact `schemaVersion` moved for this change.

### Removed

- **BREAKING** `SealedRunRecord` drops `invalidReason`, and the record's `schemaVersion` is 6. The
  field was the prior art's run-level invalidation reason, carried over under AD-24 and read by
  nothing: it appeared once in `src/`, in its own declaration, and `score` parses the record without
  consulting it. A caller could set it to any string, attest that the run was invalid, and still see
  the trial counted as completed with an empty `invalidatedAttempts` and a defect rate computed from
  it. A published field that no stage reads is a promise this package does not keep, so it is gone
  rather than wired up: honouring it would mean defining record-level invalidation and its AD-21 rung,
  which no decision specifies.

  **What to do with a version-5 record.** Delete the key and stamp `schemaVersion: 6`. A record still
  carrying it now fails to parse against the strict shape, which is the loud failure the removal is
  for. No re-run and no re-score is needed: `ScoringVersionInputs` carries the corpus, fixture,
  evaluator-configuration and scoring-policy digests and no digest of the run record, so the scoring
  version and the comparability key are both unchanged and prior results stay comparable. The three
  committed worked-example chains are the proof: `check:worked-example` rebuilds every file in each
  and compares byte for byte, and not one `evidence-artifact.json` moved in this change.

  **Where an invalid run is attested instead.** `IsolationManifest.violation`, which `core/ingest`
  raises as an `isolation-manifest-violation` condition that reaches the verdict basis, is the
  caller-facing channel that works. It is also the one the architecture kept: the 2026-07-29
  reconciliation review that mapped the prior art onto this package kept `violation` and recorded the
  run-level twin as dropped, so this removal restores a decision rather than making a new one. A
  failure the run itself produced is carried by AD-6's invalidating outcome states, `oracle-error`,
  `judge-error` and `infrastructure-error`, which `reduce-trials` already folds into
  `invalidatedAttempts`.

  The published `schemas/sealed-run-record.schema.json` is regenerated, and the two committed
  worked-example chains carry the new stamp.

### Changed

- **BREAKING** The eval contract's `schemaVersion` is 5. The `mcp` branch of `permittedInterfaces`
  carries its own operation shape: a published tool name as the whole transport identity, one
  `arguments` request channel, and a descriptor channel tagged `structured-result` over the tool's
  structured result. An `mcp` interface written against version 4, which declared a method and a
  path template and four transport channels, no longer parses. `interactionPlan[].inputBinding` and
  a sensitivity witness leg's `inputs` each gain a third arm over the same one channel. Contracts on
  the `api`, `web`, and `cli` branches parse with no edit other than their stamp.
- **BREAKING** The probe's `schemaVersion` moved to 4 for the witness side. A manifestation
  witness's `inputs` gains the same third arm, so a witness leg against a tool call is expressible.
  That widening alone adds a branch and narrows none, so it broke no version-3 probe; the signature
  side then moved the stamp to 5 and does narrow. Read the two together: migrating from version 3
  goes straight to 5, and the version-5 entry below carries the edits it needs.
- **BREAKING** The sealed run record's `schemaVersion` is 5. `ObservedCallInputs` carries a ninth
  `arguments` key, so what a tool call supplied has somewhere to live and a pointer at
  `/interactions/{stepId}/call-inputs/arguments/{key}` resolves the recorded value. Every channel on
  that shape is required and nullable, so a version-4 record declaring eight fails to parse: adding
  `"arguments": null` to each observation's `callInputs` is the whole migration for a record of an
  api or command run.
- **BREAKING** The probe's `schemaVersion` is 5, its second move in this release, and two changes
  land under it. `DefectSignature` gains an `McpDefectSignature` branch declaring the published tool
  name AD-40 resolves against, and `ApiDefectSignature.interfaceKind` narrows to `api` and `web`, so
  a signature carrying `interfaceKind: "mcp"` beside a method and a path template stops parsing. And
  a signature selector's `inputBinding` gains the same ninth `arguments` channel on the same
  required-and-nullable terms, so a version-4 probe declaring eight channels fails to parse. To
  migrate: add `"arguments": null` to every `defectSignature.condition.selector.inputBinding`, and
  rewrite any signature declaring `mcp` to drop `method` and `pathTemplate` for the `toolName` its
  contract publishes.
- A probe whose defect signature names `mcp` qualifies. `qualifyProbe` reads the same supported-kind
  tuple `compile` and the pre-flight plan read, so `signature-interface-kind-unsupported` fires for
  `web` alone and its detail names the three admitted kinds. A tool-use signature stays confined to
  `response-body`, `response-status`, and its own `call-inputs`, which is the confinement compile
  already enforced, and its home operation resolves by tool name rather than by a method and a path
  template a tool call never carries.
- A tool call's evidence is confined at compile time as well as at qualification. An oracle pointer
  at `response-headers`, `exit-code`, or a stream on an `mcp` operation is
  `unreachable-check-evidence`, and one at a written file is `unresolved-artifact-reference`: a tool
  call carries its structured result on `response-body` and its error flag on `response-status` and
  fills nothing else. A witness leg on one carries those two channels and `call-inputs`.
- A transport identity is compared inside its own shape family: `api` and `web` share one because
  they share an operation shape, and `cli` and `mcp` each have their own. A tool named `notes` and an
  executable named `notes` are different things on different machines, so
  `duplicate-operation-signature` no longer reports the pair, and `resolveHomeOperation` stops
  sweeping an `mcp` interface into the api-shaped comparison. Two operations sharing a method and a
  path template across an `api` interface and a `web` interface still collide.

### Changed

- **The AI-feature shape is proven end to end against a service the test suite starts.** The suite
  stands up the toy Notes API the worked contract describes on loopback, in two builds, seeds the
  silent-write defect into one of them, probes both over real HTTP through the port implementation
  the published conformance suite already certifies, and scores the run record the seeded arm's
  observations produce. The evidence artifact that run emits equals the committed one byte for byte,
  so the worked example's authored observations are now backed by a measurement. `docs/index.md` and
  `docs/how-to/evaluate-ai-feature-behavior.md` say that, and they carry what it does not prove: no
  third-party AI feature has been evaluated, the package still executes nothing under evaluation, and
  two links in the chain stay authored, the five calls the run replays and the pre-flight verdict it
  scores under. Nothing under `src/` changed, no published surface moved, and no artifact
  `schemaVersion` moved.

### Fixed

- The `responseStatus` description in the sealed run record no longer counts how many interface
  kinds `compile` refuses. It said three, a count `cli` had already made wrong and that this release
  moves again. The sentence exists to explain why the status is not bounded to an HTTP range, and it now
  gives the reason that stays true whatever compiles: not every declared kind speaks HTTP. The
  published `schemas/sealed-run-record.schema.json` carries the corrected text.

### Changed

- The published documentation says what the response descriptor does about a tool result that carries only
  text. `docs/explanation/what-ships.md` and `docs/how-to/evaluate-tool-use-behavior.md` described this as an
  open design question; the architecture now records the answer, which is that the `mcp` kind's first version
  describes a tool's structured result and a markdown-only result sits outside it. The tool-use guide also
  says plainly that its own example declaration is the shape that answer rules out, so a reader copying it
  knows what they are copying.

### Fixed

- `npm run validate` gains a step, `check:doc-claims`, over the prose claims on the published pages.
  Nothing in the build read a page's sentences before it: `check:docs` reads frontmatter and
  whitespace, `check:doc-invocations` judges fenced commands against their declared exit codes, and
  `check:doc-counts` holds numerals. A sentence naming a symbol, citing a line, transcribing a set,
  saying which interface kinds compile, printing a JSON example, or saying a thing is not yet true
  fell through all three. Eight classes, each resolving against an artifact in the repository: a
  `path.ts:N` citation resolves and stays anchored on a symbol the cited file declares; a backticked
  identifier is declared under `src/`; a spelled-out list equals the set the source exports; a named
  failure code exists in a registry; a published JSON block parses against the schema the prose
  names; a kind a sentence accepts or refuses agrees with `SUPPORTED_INTERFACE_KINDS` and
  `UNSUPPORTED_INTERFACE_KINDS`; a page reprinting a string the binary emits or a value an artifact
  carries reprints the same bytes; and a sentence claiming something is true as of now, or not yet
  true, is registered with how it is settled, by a predicate the script runs or by a recorded human
  reading with the reason no artifact decides it. `validate` runs twenty-three steps.
- `Operation`'s published description no longer says two operations collide "after parameter-name
  erasure". One string carries that sentence onto all four interface branches of
  `schemas/eval-contract.schema.json`, and `compile/interface-inventory.ts` erases nothing for a
  command or a tool call: their transport identities are an executable joined to its subcommand path
  and a published tool name. The description names the transport identity and points at the module
  that computes it per kind.
- The tool-use guide said a dev-corpus exemplar was missing while
  `corpus/dev/contracts/notes-tool-server.json` shipped and declared `mcp`. The remaining gap is the
  channel model for a text-shaped tool result, which is what the sentence now says.
- A correction to the 1.4.2 note below, which said `mutationOperator` "was the only field in that
  route without one". `expectedObservableFailure` on the same `controlled-mutation` route carries no
  description either (`src/core/schemas/probe-qualification.ts:87`). The 1.4.2 text is left as it
  shipped, because a released note records what that release said and a reader may be holding it
  against the version they are running, so the correction lives here instead.
- The agent guide's `defectSignature` example parses again. It lost `"arguments": null` when the
  probe's input binding went to nine channels, so a reader copying the block got
  `condition.selector.inputBinding.arguments: expected record, received undefined`.
- `check:doc-invocations` compares the diagnostic a page transcribes, and not only the exit code it
  declares. Exit `4` is every structural failure's code, so a page could name one failure while the
  binary reported another and the gate stayed green. A `text` fence directly under a declared-exit
  command is now compared line for line against that run's stderr. Each documented line has to be the
  whole line: failure codes share prefixes, so an unanchored one would describe a sibling failure as
  readily as its own. `...` inside a line elides characters there.
- `check:doc-invocations` reads a page's own heredoc ahead of any file at the same path in the
  clone. A leftover `mcp-contract.json` at the repository root, of the kind a reader following
  `docs/how-to/evaluate-tool-use-behavior.md` creates, silently replaced the bytes the page writes
  and decided the gate's verdict.

## [1.4.2] - 2026-09-09

### Changed

- Documentation now says plainly who performs the mutation. The twin-run passages explained the loop
  without stating that the author edits the artifact by hand, so a reader could not tell whether the
  package plants the defect. `docs/index.md`, `docs/explanation/behavioral-evaluation-contracts.md`,
  `docs/how-to/author-behavioral-contracts.md`, `docs/reference/glossary.md`, and the agent,
  AI-feature, and workflow how-to guides each state it where the idea is introduced.
- `mutationOperator` on the `controlled-mutation` qualification route carries a description. It was
  the only field in that route without one, and it is an opaque caller string that no code reads, so
  a reader met the term with nothing explaining it. The glossary and the AI-feature guide now
  document it too.
- The explanation page carries less that a reader does not act on. `What an eval contract declares`
  was a five-bullet field inventory and is now a paragraph plus the sensitivity witness, the one part
  of it that is the twin run applied to a single operation. The verdict ladder, canonical
  serialization, lineage fields, and the failure-code shape leave the page for
  `docs/reference/glossary.md` and `docs/reference/cli-commands.md`, which already carry them, and
  the two scoring sections collapse into `Three ways to get a wrong answer`. The interface-kind
  detail the page dropped is now stated in all five `docs/how-to/evaluate-*.md` guides.
- `docs/explanation/roadmap.md` is renamed to `docs/explanation/what-ships.md`, so the URL matches
  the page's own title and its shipped-state content. A reader following a link labelled roadmap
  reached a page about what already ships. The four inbound links in `docs/404.md`, `docs/index.md`,
  `docs/reference/cli-commands.md`, and the explanation page are updated; the sidebar is
  autogenerated from the directory, and `sidebar.order` is unchanged.
- The tool-use section on `What Ships` is cut to what a funding decision needs: the kind is refused,
  and the response descriptor is the open design question. The gate codes, the port-message unions,
  and the conformance arm were restating
  [evaluate tool-use behavior](/how-to/evaluate-tool-use-behavior/), which the section links.

## [1.4.1] - 2026-09-09

### Added

- Five how-to guides, one per system shape people point this package at, under `docs/how-to/`.
  Agent behavior and skill behavior cover the two `cli` shapes, workflow behavior covers a multi-step
  interaction plan, AI feature behavior covers the `api` shape the library was designed around, and
  tool-use behavior covers the `mcp` kind. Each states plainly what is proven and what is not, and
  every fenced contract fragment in them was parsed against the published schemas before it was
  written down. The documentation index gains a table routing a reader from their own system to the
  matching guide.
- A tool-use section in `docs/explanation/roadmap.md`. The roadmap named MCP support in neither of
  its two scope lists, so a reader deciding whether to fund it had nothing to read. It now carries
  the four blockers: three coded gates refuse the kind, `ProbeRequest` and `ProbeObservation` have no
  branch for it, no adapter or conformance arm exists beside the shipped `api` and `cli` ones, and a
  markdown `content` array gives AD-4's quantifiers no JSON collection to range over.

### Fixed

- Documentation no longer promises a planted defect the probe schema cannot accept. The mutation
  loop in `docs/explanation/behavioral-evaluation-contracts.md` and the glossary's planted-defect
  entry both listed a swapped model beside a weakened prompt. `ProbeQualification`'s
  `controlled-mutation` route requires a `targetArtifact` naming what changed and `rollbackVerified`
  proving it was restored, and vendor model weights fill neither field. Both pages now state the
  artifact requirement and keep the prompt mutation, which qualifies as a planted defect whenever
  its effect shows up in what came back.
- The `scoringVersion` comparison in `docs/how-to/author-behavioral-contracts.md` read as a rule the
  library applies. `compareDominance` gates on `comparabilityKey` and on each side's
  `strength.comparable` and reads no `scoringVersion`, so the passage now names which check the
  library makes and which one is the reader's own.
- The glossary states that `EvaluatorConfiguration.modelSnapshot` names the model the evaluator ran
  on. No artifact names the model the system under test ran on, and a reader meeting the field had
  nothing to stop the opposite reading. The system-under-test entry drops "a model" from its list
  for the same reason: `PermittedInterface` declares four interface kinds and none of them is a bare
  model call.
- The comment over `WitnessInputs` in `src/core/schemas/sensitivity-witness.ts` described the shape
  as it stood before 1.3.0. It claimed only the sensitivity leg took the union, that
  `ManifestationWitness` and `FixtureReset` kept the transport spelling, and that pre-flight rejects
  a non-api interface. All three fields have taken the union since 1.3.0, and `preflight/plan.ts`
  admits `api` and `cli`. The block now says what each of the three takes and why the port's own
  `ProbeRequest` union is what carries the reach.
- `comparabilityKey`'s published field description in `src/core/schemas/evidence-artifact.ts` gave
  AD-7's specification wording, "the scoring policy digest plus the corpus digest restricted to the
  probes both results cover", with no statement of what the restriction resolves to. `emit` digests
  the scoring policy digest and the sorted admitted probe identifier list, and the corpus digest
  bytes are not an input. The description now says that, and a reviewer had already filed a finding
  against correct prose on the strength of the old wording. `schemas/evidence-artifact.schema.json`
  was regenerated; it is the only one of the twelve published schema files whose bytes moved, and no
  shape changed.

## [1.4.0] - 2026-09-09

### Added

- The reason a probe failed AD-9's qualification gate is reachable from the published package.
  `runScore` returns `qualification` next to the artifact and the ladder, carrying the closed
  `QualificationFailureCode` set that decided the probe, and the `score` command writes one line per
  reason to stderr in the `eval-quality: <code>: <artifactPath>: <detail>` shape. Before this, an
  unqualified probe drove each oracle to `infrastructure-error` where no higher-precedence condition
  had resolved it, and the run to exit 3, with the reason recorded nowhere a consumer could read: `qualifyProbe` and its reason-code type were both
  off the exports map, so diagnosing a rejection meant reimplementing the gate. The barrel now also
  exports `QUALIFICATION_FAILURES` with the `QualificationFailure`, `QualificationFailureCode`, and
  `QualificationResult` types. No artifact schema changed.

### Fixed

- A contract can assert that a collection is empty. AD-4's empty-collection introduction condition fired
  for every operand of every operator, so `count-tolerance(coll, 0, 0)` could never resolve `true` against
  a genuinely empty collection, and `existence` over a pointer resolving to a present-but-empty array
  resolved `insufficient-evidence` even though `existence` only asks about presence. The condition now
  exempts a closed list of three named operators, the ones that read a property of the collection itself:
  `count-tolerance` reads its cardinality, `existence` and `absence` read its presence. All three resolve
  over a collection observed to be present and empty. Every quantifier and every other operator keeps the
  interception, and a collection-typed pointer that resolved `absent` still resolves `insufficient-evidence`
  under all three, so a missing collection never certifies as an empty one. The disjunctive escape hatch
  AD-4 struck stays closed on `any`'s own fold. One disagreement is left standing and is recorded in AD-4:
  `deep-equality(coll, [])` and `equality(coll, [])` still resolve `insufficient-evidence` over the same
  evidence where `count-tolerance(coll, 0, 0)` resolves `true`, because one totality covers a whole leaf
  and exempting `equality` would also exempt a `{ literal: [] }` operand.
- Pre-flight's `seeded-faults-scoped` check no longer fails on a leg that is the fault leg's own
  probe wearing a second label. The clean-leg set excluded the fault leg by leg id alone, so a
  sensitivity witness leg spelling the manifestation witness's inputs was read as independent
  evidence, the witness fired on it, and the check reported a scoping violation. A clean leg is now
  dropped when it issued the fault leg's request and received the fault leg's answer. Both are
  compared as canonical digests: the request with its correlation identifier neutralised, the
  answer as the evidence a relation can address, which carries AD-11's projected body, so a field
  the operation declares volatile is already out of it and a server-minted identifier stops being a
  difference. Both halves are required. Answers alone would drop AD-10's own worked example of two
  distinct nonexistent identifiers both returning 404, and requests alone cannot see that a system
  answered one request two ways. The comparison lives in the reducer, where the answers are in
  hand, beside the `state-reset` row that already compares two legs there.
- `seeded-faults-scoped` fails when no clean leg survives that comparison. It was satisfied before,
  so a defect seeded against an operation with no other leg certified its own scoping from no
  observation at all. A check that examined nothing has established nothing, which is the rule a
  sensitivity relation resolving `insufficient-evidence` already follows. The note names the cause,
  since an operation with no other leg and an operation every one of whose legs ran the fault leg's
  probe are different authoring mistakes.

## [1.3.0] - 2026-09-09

### Fixed

- A seeded defect against a command-line system under test is representable. `ManifestationWitness.inputs`
  and `FixtureReset.inputs` were `ApiWitnessInputs`, the four transport channels, while a sensitivity
  witness leg has taken the `WitnessInputs` union since 0.3.0. Both are the union now. The consequence of
  the gap was total for the `cli` mechanism: command channels failed the `Probe` parse, transport channels
  reached `requestOf` and threw `undeclared-mandatory-input` for supplying transport channels to an
  operation that runs behind a command, and the only shape that parsed was `manifestationWitness: null`,
  which pre-flight records as a failed `seeded-fault-fired` check. Every `defect` and `zero-action` probe
  against a command was therefore unscoreable, and `runScore` returned a null verdict. `requestOf` already
  branched on both shapes, so the plan side needed no change: 0.3.0 widened the contract side and left
  these two behind.

### Fixed

- The publish workflow's verify step waits ten minutes and revalidates the registry metadata. The
  1.2.0 publish succeeded and the step failed: the tarball was on npmjs.org and the metadata had not
  caught up inside the old two-minute window, so a green release reported as a failed one. The window
  is now sixty attempts at ten seconds, and `npm view --prefer-online` revalidates rather than
  trusting a cached metadata document.

## [1.2.0] - 2026-09-08

### Added

- `createCommandLineAdapter` spells a repeatable option. An array value in the `option` channel
  emits `--{key}` once per element, in the array's order, and an array in the `argument` channel
  contributes one positional token per element. A channel record holds one value per key, so a
  caller could previously send `--env-pass` once; a great many command-line tools accept an option
  several times and collect the values. The old behaviour for an array was a single
  `--env-pass ["A","B"]` token, which reaches no parser that understands it, so nothing can depend
  on it. An empty array emits nothing, the same as `false`.

### Fixed

- The documentation site pins `astro` 7.2.9. 7.2.4 carries a critical advisory, remote code
  execution through AVIF image optimization (GHSA-26w7-cxv4-gfx2), and three high advisories reached
  the same graph through `js-yaml`, `sharp`, and `svgo`. The known-vulnerability audit job had been
  failing on all four. 7.2.9 published on 2026-08-26, so it clears the seven-day lockfile-age window
  the same job enforces.

## [1.0.0] - 2026-09-08

No code changes since 0.5.0. From here the package follows semantic versioning on its published
surface: a breaking change to a command, an export, or a schema is a major bump.

## [0.5.0] - 2026-09-08

Version bump only. 0.4.0 was never published: the first publish run from its commit bumped to 0.5.0
before publishing, so the 0.4.0 changes below shipped in this version.

## [0.4.0] - 2026-09-08

### Added

- `createCommandLineAdapter`, a reference `EnvironmentProbePort` adapter for the `cli` mechanism,
  ships from `eval-quality/adapters`. It spawns a real child process (argv only, never a shell
  string), authorized by a `CommandTargetPolicy` mapping outside the contract: a denies-by-default
  `(interfaceId, executable)` pair naming the real executable, the permitted subcommand paths, a
  working directory, per-artifact file paths, and elapsed-time and output-byte caps. A non-zero
  exit is an observation, never a fault; only a policy denial, a cap, an abort, or a failure to
  start the process throws.
- `runCommandLineProbeConformance`, the `cli` arm of the environment-probe conformance suite,
  ships from `eval-quality/conformance` alongside a new `command-probe` entry in
  `CONFORMANCE_OUTCOME_COUNTS` (15: the six shared assertions plus nine covering the denial paths,
  a non-zero exit, shell-injection safety, artifact capture, and both caps).

## [0.3.0] - 2026-09-08

### Added

- A contract can describe a system under test that runs behind a command. `permittedInterfaces` is
  now a union discriminated on `kind`. The `api`, `web`, and `mcp` branches carry the shipped
  operation shape, so every existing contract parses unchanged; `web` and `mcp` still
  fail compilation under `unsupported-interface-kind`, which is how AD-10 says an undeclared kind
  fails. The `cli` branch carries a command operation: a logical `invocation` of an executable plus
  a subcommand path in place of a method and a path template, a `requestShape` over `argument`,
  `option`, `environment`, and `stdin`, an `artifacts` list of the files it writes, a
  `descriptorChannel` naming the output channel its one `responseDescriptor` describes, and the
  same `stateChangeMarker`, `volatilePointers`, and `sensitivityWitness` an api operation carries.
  `invocation.executable` is an `Identifier`, so `/usr/local/bin/tool`, `./tool`, and
  `http://host/tool` are parse errors: AD-35's rule that a contract never names a target is
  enforced by the schema rather than by a check nobody wrote.
- An operation's declared output channel is descendable through its response descriptor. AD-19
  gives every operation one descriptor, and `descriptorChannel` says which channel it describes, so
  `/interactions/{stepId}/stdout/{key}` resolves against a command operation's descriptor exactly
  as `/interactions/{stepId}/response-body/{key}` resolves against an api operation's. Reachability,
  the captured-pointer channel rule, and `quantifier-over-non-collection` all ask the operation
  which channel that is instead of assuming the response body. A tailed pointer at the stream an
  operation does not nominate is still `unreachable-check-evidence`.
- `call-inputs` addresses the four command channels as well as the four transport channels, so a
  command contract can address its own declared inputs. The channel partition is unchanged.
- `interfaceKindOf` and `commandOperationOf` join `PlanIndex` beside `operationOf`, which keeps
  returning an api-shaped operation. A caller that reads a kind-specific field asks the kind first.
- `artifact` is an eighth evidence channel, spelled `/interactions/{stepId}/artifact/{artifactId}`
  plus a tail. It takes a declared identifier segment before its tail for the reason AD-26 gives for
  `call-inputs`: a channel that names one of several things needs something to resolve against. The
  identifier resolves against the operation's own `artifacts` list, and a name absent from it fails
  compilation under `unresolved-artifact-reference` rather than resolving absent, on AD-26's
  precedent for a dangling reference-set identifier. `descriptorChannel` gains its `artifact` arm,
  so an operation may nominate a written file as the channel its response descriptor describes.
- `unresolved-artifact-reference`, `irreducible-step-reference`, and
  `excluded-content-in-declaration` join AD-5's registry, which now carries twenty-six codes. The second reports two steps of one direction that render to the same
  derived reference even fully escalated: that was a bare `TypeError` out of `seal`, the one
  authoring fault in the package that reached a caller as a stack trace rather than a code and a
  path, and `compile` now reports it before `seal` is called.
- The environment-probe port carries two request shapes and two observation shapes, discriminated on
  `kind`. A command request names a logical `executable` and a `subcommandPath` and carries the four
  command channels; a command observation carries `exitCode`, `stdout`, `stderr`, and the files the
  run wrote. AD-35's rule is enforced the same way on both: the adapter maps the logical name to
  something runnable and builds the argument vector, and is never handed one to execute.
  `planPreflight` admits a command interface and plans command legs; the reducer reads a non-zero
  exit as the clean-control anomaly a 4xx is on the other kind.
- The sealed run record records what a command run produced: `Observation` gains `artifacts`, keyed
  by the declared artifact identifier, and `stdout`/`stderr` become tagged values so a nominated
  output channel a harness captured as JSON is descendable at score time rather than resolving
  absent. `callInputs` carries all eight input channels.
- `Observation.principal` records the declared account the harness acted as. A `{ principal }` input
  binding is presence-only by construction, so without it two steps of one operation binding `owner`
  and `other-user` both matched every observation and both resolved `several`, which left the two
  critical-severity cross-user behaviours expressible and unscoreable.
- A defect signature may name a command operation. `DefectSignature` is a union of the shape that
  declares a method and a path template and one that declares an invocation, and qualification
  admits a `cli` signature on the same terms it admits an `api` one.
- Two command contracts ship in `corpus/dev/`, one describing its output on standard output and one
  through a file it writes. The corpus is twenty-one contracts now, eighteen of which compile.
- **AD-18 is enforced against the contract rather than only against this repository's own corpus.**
  The decision excludes credentials, tokens, real names, email addresses, account identifiers, and
  transaction content from every artifact this package produces or publishes, and binds "published
  examples and test fixtures as strictly as real runs"; the only mechanism was a test that greps
  `corpus/dev`. `compile` now walks the whole contract and fails with
  `excluded-content-in-declaration` on a string whose shape is a PEM private key header, a token
  with an issuer prefix, an email address, an IBAN or SSN, or a card-shaped digit run. It runs
  unconditionally rather than under `--strict`, since AD-18 has no lenient reading, and the failure
  names the category and the path and quotes none of what it matched. Only value-shaped patterns
  gate: a contract for an authentication API declares `password` body keys and `Authorization`
  headers, which is what AD-18 says a declaration is for, so the name-shaped half of the scan stays
  a review gate in `tests/architecture/dev-corpus.test.ts`. **This rejects contracts that compiled
  before**, which is the point; the fix is to store a digest or an AD-8 opaque reference.

### Changed

- **BREAKING** The eval contract's `schemaVersion` is 4. `permittedInterfaces` is a union rather
  than a single shape, `interactionPlan[].inputBinding` is a union of the transport and command
  spellings, and a sensitivity witness leg's `inputs` is a union of the same two. Every version-3
  contract parses on the api branch with no edit other than its stamp. The published
  `eval-contract` schema names `Operation` as a shared definition, so a consumer that read the
  operation shape inline now follows one `$ref`.
- `unsupported-interface-kind` fires on two kinds rather than three. AD-10 closes a kind until its
  probe semantics are declared, and a command's are; `web` and `mcp` are unchanged.
- A witness leg's standard input is a three-arm tagged value, `json`, `text`, or `absent`, matching
  the observed body rather than the request body. Standard input is a byte stream, so a command
  that reads a prompt receives text that was never JSON, and routing it through the `json` arm as a
  JSON string would make the leg claim a serialisation the command never sees. A leg supplying text
  is exempt from that channel's key comparison, because nothing on the leg says which of the
  channel's declared keys the text fills.
- The interaction pointer's `call-inputs` segment accepts four more channel names, which widens the
  pattern the `probe` and `rubric` schemas embed. Both documents move; no field is retyped and
  every existing document still parses, so neither artifact's `schemaVersion` changes.
- `undeclared-mandatory-input` now says what an operation with no exemption to claim can do when its
  output is insensitive to its declared inputs by design. AD-10's relation is the author's to choose
  and need not assert the two legs differ, so such an operation declares a witness whose relation
  says so and gets the weaker guarantee that follows.
- A witness leg supplying a channel as opaque text fills the one key that channel declares. A
  `KeyedShapeDescriptor` can say what keys a channel carries and cannot say "one opaque stream", so
  a command that reads a prompt is declared by naming the one thing the stream carries. A channel
  declaring no required key, or more than one, has nothing for the text to be or no way to say which
  it fills, and both are `undeclared-mandatory-input` rather than a comparison that abstains.
- **BREAKING** The sealed run record's `schemaVersion` is 4 and the probe's is 3. The record retypes
  `stdout`, `stderr`, and `callInputs` and adds `artifacts` and `principal`; the probe retypes its
  defect signature and widens the signature selector's input binding.
- `seal` calls a command a command. Every operation rendered to an evaluator as "the _n_ endpoint",
  which told the evaluator something false about what it was reading, and the noun follows the kind
  now. The brief's own shape is unchanged and takes no bump.
- Two hand-maintained channel sets in qualification are derived from the channel vocabulary rather
  than transcribed. They were `ReadonlySet<string>`, so adding a channel to the enum did not fail
  the typecheck there and the new channel would have answered "no" to both questions silently.
- `IsolationManifest.violation` and its three observed-value arrays reject an empty string. An empty
  violation invalidated a run while naming nothing, and an empty observed value rendered a basis
  line with nothing after its colon.
- `atOrAboveFloor` looks up both operands before comparing them. `indexOf` answers `-1` for a value
  the severity ladder does not name, and `-1 >= -1` read as "at or above the floor" for two values
  on no ladder at all.
- The strength vector counts probe identifiers rather than entries. Nothing below it enforces one
  entry per identifier, and a repeated one counted its trial-set result twice on both sides of one
  ratio, which left the rate right and the raw counts wrong.
- A rubric criterion scored twice in one record is a `duplicate-record-identifier` condition under a
  fourth subject, `judge-result`. That is AD-17's record-decidable half; the other half, that a
  scored criterion is one the cited rubric declares, needs the rubric artifact, which no stage row
  names as an input, and is the caller's on the terms AD-12 already states for the remediation cap.

### Comparability

- **Every score computed under 0.2.0 is incomparable with every score computed after this release,
  including scores of contracts that speak HTTP and never touch a command.** AD-11 computes the
  scoring version from a domain-separated object whose first named field is the contract schema
  version, and that field moves from 3 to 4 for every contract in the tree. A run scored before and
  a run scored after therefore carry different scoring versions by construction, and AD-12's rule
  that a sealed set is immutable for its scoring version means the earlier results are not
  invalidated: they remain true of the version they were computed under, and no comparison spans
  the two. Rotate the corpus rather than re-scoring against the old version.
- The comparability key is unaffected in shape. It is the scoring policy digest plus the corpus
  digest restricted to the probes both results cover, and neither moved for a reason of this
  release's own; the corpus digest moves because the corpus gained two contracts, which narrows a
  comparison to the intersection and records the excluded probes, exactly as AD-7 intends.
- Eleven of the twelve interchange artifacts carry a `schemaVersion` and three of them moved: the
  eval contract 3 to 4, the sealed run record 3 to 4, and the probe 2 to 3. What that does to a
  document written against 0.2.0, measured against this build rather than reasoned about:
  - **A version-3 eval contract still parses and no longer compiles.** Every field it carries is
    still legal and the api branch accepts its bytes, so `EvalContract.parse` succeeds; `compile`
    refuses it with `schema-version-mismatch`. Restamping is the whole edit.
  - **A version-3 sealed run record does not parse.** `Observation.artifacts` is a required key,
    `stdout` and `stderr` are tagged values rather than strings, and `callInputs` carries eight
    channels rather than four. A harness that wrote 0.2.0 records writes new ones.
  - **A version-2 probe carrying a defect signature does not parse**, because `DefectSignature` is
    a union whose branches carry different keys and the signature must now name its
    `interfaceKind`. **A version-2 probe with no signature does parse**: a clean control and a
    zero-action probe carry none, so a corpus of those needs its stamp moved and nothing else.
  - **An environment-probe adapter breaks in both build modes.** `ProbeRequest` and
    `ProbeObservation` are unions now, so an adapter typed against the api shape stops satisfying
    the port's parameter type and fails the typecheck at the boundary; an adapter that compiles
    anyway, or that was written in JavaScript, fails the published conformance suite, which checks
    that the observation echoes the request's `kind` before it checks anything else. Both are
    intended: an adapter that ignores `kind` answers a command request with an HTTP observation.
- **`compile` now rejects a stale eval-contract `schemaVersion`.** AD-11 says a reader accepts an
  equal version only and throws `schema-version-mismatch` outside it, and until this release no
  shipped stage did: a version-3 contract whose shape was still legal parsed, compiled clean under
  `--strict`, and reached `emit`, where its stale `3` went into the scoring version as
  `contractSchemaVersion`. The score came back well-formed, carried a scoring version nothing else
  would ever equal, and gave no sign anything was wrong. `EVAL_CONTRACT_SCHEMA_VERSION` is exported
  beside the schema and `compile` compares the stamp against it before any other check runs, so a
  contract written for another version is refused with the code AD-11 names rather than read
  leniently. **This rejects documents that compiled before.** Restamp a contract you have checked
  against the version-4 shape; every version-3 document still parses, so the stamp is the only edit
  a contract that used no removed field needs.
- AD-5's registry grew from twenty-three codes to twenty-six and `unsupported-interface-kind`
  narrowed from three firing conditions to two. A caller matching on the registry's length or on
  that code's exhaustive set of kinds needs both.
- **Two codes answer differently for a `cli` contract than they did for any contract before, because
  both now read the operation's nominated channel instead of assuming the response body.**
  `captured-channel-undeclared` used to fire on every channel but `response-body`; it now fires on
  every channel but the one the referenced operation's response descriptor describes, so a capture
  from `stdout` off a command operation compiles where it previously failed, and a capture from
  `response-body` off that same operation now fails where it previously compiled.
  `unreachable-check-evidence` follows the same rule through `descendThroughDescriptor`. Neither
  changes for an api contract: the described channel there is `response-body`, which is what both
  checks hard-coded.
- The published `eval-contract` schema names `Operation` as a shared definition, so a non-TypeScript
  consumer that read the operation shape inline now follows one `$ref`.
- **A command interface cannot be authorized, so AD-35's default-deny mapping does not cover the
  mechanism this release adds.** `ProbeTargetAuthorization` has one shape and every field in it is
  HTTP: scheme, host, port, resolved addresses, methods, safe methods, redirect and byte caps. An
  adapter that runs commands therefore has no policy to declare and no conformance arm to run
  against, and the published suite says so in its own header rather than leaving a green run to
  imply otherwise. The suite does now check that an observation echoes its request's `kind`, so an
  api adapter can no longer pass by answering with the wrong mechanism; that is the repair. The
  declaration and the command assertions are an addition to the published surface and are not made
  here.

### Fixed

- **Nothing graded a command contract, which is why the rest of this section exists.** AD-31's
  fourteen relevance and satisfaction predicates are asserted through a generated table that reads
  `CORPUS_CELLS`, and the two command contracts went into `DEV_CORPUS_CONTRACTS` only, under a
  comment claiming they graded like any other. Three predicates answered confidently and wrongly
  under a green suite. `tests/coverage/command-coverage.test.ts` now grades both, asserting the
  whole fourteen-verdict table rather than the rules that happen to be interesting.
- Rule 7 was unsatisfiable for every command contract. `satisfaction.ts` resolved the read-back
  step through `operationOf`, which answers `undefined` for a command operation by design, and read
  that as "no operation". Every site that asked the narrow accessor a kind-neutral question now
  asks `anyOperationOf`; `operationOf` stays narrow, which is what makes it safe to read an
  api-only field through.
- `descriptorRoot` built `/artifact` where every pointer the grammar admits starts
  `/artifact/<artifactId>`, so rules 1, 2, 4, 6, and 7 compared against a pointer no compilable
  contract can contain, and the match in the other direction accepted any declared file.
- A file the run did not write resolved to `null`, which AD-26 counts as present, so an oracle
  asserting a missing file exists passed. It resolves `ABSENT`. The lookup uses `Object.hasOwn`,
  since `Identifier` admits `constructor`.
- AD-4's empty-collection abstention could never fire for a command operation: the predicate that
  decides whether a pointer denotes a declared collection hard-coded `response-body`. It asks the
  operation which channel its descriptor describes, so a quantifier over a declared collection that
  came back empty abstains instead of answering vacuously true.
- Quoted evidence on the `artifact` channel is audited against the file the finding cited.
  `QuotedEvidence` is two arms: an `artifact` channel with a named file, and the other seven with a
  null identifier. The first spelling was one shape with a nullable identifier and the pairing
  stated in prose, which admitted `channel: "response-body"` with a non-null `artifactId`;
  `projectChannel` reads the identifier only on the artifact channel, so such a quotation was
  audited against the response body and a record naming a file it never consulted produced no
  `unwitnessed-quotation` condition at all. A refinement would not have closed it either, for the
  reason `evidence-artifact.ts` records where it narrows a mode to a literal: a refinement never
  exports, and AD-13's generator synthesises witnesses from a branch's own JSON Schema. Two arms put
  the rule in the published document. The projection unwraps that one file's own text.
  Serializing the whole `artifacts` map escaped every newline and quotation mark, so a quotation
  from a file with more than one line could never be witnessed, and it searched every file at once,
  so a quotation found in a file the finding did not cite was reported as witnessed.
- A quantifier's legality was checked against the descriptor of a different file.
  `targetsDescribedChannel` is the one predicate every consumer asks now, since comparing the
  channel without the identifier was wrong at three separate sites.
- Reachability answers `unreachable` for a pointer naming an artifact the operation does not
  describe. It abstained, which let a probe-side condition pass silently.
- **A defect signature may no longer address the `artifact` channel.** An artifact identifier is
  minted per contract, so a signature carrying one resolves against exactly the contract it was
  authored on, which is the defect AD-40 already retracted once by dropping `operationId` from the
  resolution key. `condition-artifact-channel-contract-local` joins `QUALIFICATION_FAILURES`, which
  now carries twenty members. The restriction lifts the day the vocabulary reserves an
  identifier meaning "the artifact this operation describes", the way the reserved step identifier
  works; until then a signature reaches a written file through the descriptor channel of whatever
  operation it binds.
- **The published conformance suite certified nothing.** It checked that a resolved value parsed as
  a `ProbeObservation` and never that the observation answered the request: with both port messages
  now unions, an adapter could answer a command request with a schema-valid HTTP observation and
  pass nineteen of nineteen without running a command. The suite compares `kind`, `probeId`,
  `interfaceId`, and `operationId` before it checks anything else. The suite's header now also says
  plainly that it certifies nothing for a command adapter, since every assertion in it is authored
  against an api request.
- Real pre-flight had the same hole one level up. `reducePreflight` throws
  `port-contract-violation` when an observation's `kind` is not the leg's. Narrow to `kind` on
  purpose: `interfaceId` and `operationId` already have a reader that reports a mismatch as a
  failed `interface-present` verdict, and throwing on them would turn a shipped verdict into a
  fault.
- `set-membership` against a declared reference set now answers. A `{ referenceSet }` operand in
  the set position resolved to the declared members themselves, and members are objects, so the
  operator compared a whole object against the scalar the value operand resolved to and answered
  `false` for every correct system. The negated spelling, which is how "none of these appear" is
  written, answered `true` for every system forever. The operand now resolves to the set's single
  declared key, which is the behaviour `ReferenceSetDeclaration` has always documented, so
  `for-all(rows, set-membership({ pointer: "@/id" }, { referenceSet: "..." }))` reconciles a page
  against a declared set as AD-20 rule 6 intends. Compilation now reports
  `malformed-operator-expression` when a reference set used in that position declares more than one
  key or carries a member missing the declared key: both were previously accepted and cannot be
  projected. The grammar is unchanged, so no `schemaVersion` moved and no published schema
  changed. A contract relying on the old always-`false` answer will start reporting real results.
- Compilation now reports `malformed-operator-expression` when a `covers-by-key` reference set
  carries a member missing `expectedKey`. That member made the operator answer `false` for the
  whole collection, which reads as a detected defect in the system under test, and the compiler
  walked past exactly that shape.
- `containment`'s documentation now states that a `{ referenceSet }` candidate matches whole
  declared members, so a container element carrying any field the set does not declare never
  matches, and points to `covers-by-key` or the projected `set-membership` for reconciling rows
  against a declared set. Behaviour is unchanged.

### Changed

- A failed schema parse now prints the issues it already carried. `compile`, `seal`, `preflight`,
  and `score` all raise `schema-parse-failure` with the Zod error attached as the fault's `cause`,
  and the renderer discarded it, so the whole message an author outside this repository got was
  `schema-parse-failure: EvalContract: input does not conform to the EvalContract schema`. It now
  prints one indented `<location>: <message>` line per issue under that first line, located by an
  RFC 6901 pointer over the failing value, sorted so two runs over the same input print the same
  bytes, and capped at twenty issues followed by a count of the rest. The first line is unchanged,
  so anything matching on it still matches.
- `publish.yml` pushes the release commit with a GitHub App token instead of the job's own
  `GITHUB_TOKEN`. A `GITHUB_TOKEN` cannot be granted a ruleset bypass and an App can, and
  `protect-main` carries a `code_coverage` rule that refuses direct pushes to `main` with
  `GH013 ... Code coverage checks require merging via API or UI`. Publish run 34245836441 hit that
  and stopped with `0.3.0` committed inside the runner and nothing pushed. The token is minted from
  `RELEASE_APP_ID` and `RELEASE_APP_PRIVATE_KEY` only for a run that actually bumps, so a
  `bump=none` publish still runs on `GITHUB_TOKEN` alone. It is the same mechanism, and the same
  App, that releases `bmad-method-test-architecture-enterprise`. npm authentication is untouched:
  trusted publishing over OIDC, no npm token anywhere.

## [0.2.0] - 2026-09-04

### Added

- The `ingest` stage at `src/core/ingest/`, which turns a caller's sealed run record, isolation
  manifest, and evaluator configuration into validated observations plus every cross-artifact
  condition it detected. It enforces the rules six shipped schema fields and AD-16 name `core/ingest`
  as the enforcement point for. It is reached through the `score` command and `runScore` below, and
  each of its eleven conditions lands on the Invalid rung of both verdict ladders.
- Documentation for the two published subpaths that had none: `eval-quality/adapters` and
  `eval-quality/conformance` are covered by a new "Ports, adapters, and the conformance suite" page.

- Two compile-time failure codes in AD-5's registry, the closed enumeration `compile` reports
  against: `binding-cycle`, for a cycle over a compiled plan's capture edges and `after` edges taken
  together, and `captured-channel-undeclared`, for a captured pointer naming any channel but
  `response-body`. The registry's move from 21 entries to 23 is itself a break for an exhaustive
  match; see **Changed** below.
- **The `score` command, an addition to `0.2.0`'s surface.** `eval-quality score`
  runs `ingest` → `score` → `emit` over a sealed run record and mints an `EvidenceArtifact`. Required
  flags: `--record`, `--contract`, `--probe`, `--preflight-verdict`, `--policy`, `--corpus-digest`.
  Optional: `--isolation-manifest`, `--evaluator-configuration`, `--private-manifest`,
  `--corpus-root`, `--out`, `--strict`. It exits **0, 1, 2, 3, 4, 5,** or **64**: the ladder's own
  0/2/3, `1` when `--strict` promotes a CONCERNS, `4` on a structural failure and `5` on a runtime
  fault (both reachable the same way every other command's catch block reaches them), and `64` on a
  usage error. `runScore` (`RunScoreOptions`/`RunScoreResult`) is exported alongside it from
  `eval-quality`'s library surface.

### Changed

- **Pre-1.0 SemVer: the next release is `0.2.0`, and a `0.1.x` range no longer holds.** Every item
  marked BREAKING below breaks against `0.1.0`. Pin exactly, or move the range to `0.2.x` once you
  have read the two runtime statements below: none of these breaks announces itself as a version
  mismatch while your program is running.
- **BREAKING: nine `schemaVersion` bumps across six of the twelve interchange artifacts.** AD-11,
  which fixes version identity and requires a break to be disclosed on release, reads "adding an
  optional field is a `schemaVersion` bump recorded in the field's own description; removing or
  retyping is breaking". Each of the nine bumps added a required field, which retypes the shape. The
  numbers below are each artifact's net move from the version a caller pinned to `0.1.x` holds.
  Except where a bullet says otherwise, no document at the older version parses.
  - **BREAKING** sealed run record **1 → 3**. `mode` became required: AD-21's run mode, `production`
    or `contract-scoring`, supplied by the caller on the record, with no schema default and never
    derived, recomputed, or defaulted afterwards. Then `sequence` became required on every
    observation, so ordering is read from that field and never from array position. It must be a
    positive integer, unique within the record; it need not start at 1 and need not be contiguous,
    so `[5, 12, 40]` is a valid set of sequences. Uniqueness is a cross-observation rule that JSON
    Schema cannot express, so `schemas/sealed-run-record.schema.json` publishes `sequence` as a
    required positive integer and nothing more: a validator driven by the published schema alone
    accepts a record with duplicate sequences that this package rejects. Neither a version-1 nor a
    version-2 record parses.
  - **BREAKING** eval contract **1 → 3**. `InteractionStep.cardinality` became required
    (`exactly-one`, `at-most-one`, `any`). Then `testData.principals` and `testData.resources`
    became required keys that accept `null`: a contract declaring neither writes `null` for both,
    and omitting the keys fails to parse.
  - **BREAKING** evidence artifact **1 → 3**. `ScoringVersionInputs` gained a required sixth field,
    `mode`. Then the contract-scoring branch gained a required `uncitedFindingGaps` array, where
    `[]` is legal and the key itself is what is mandatory. That second bump is branch-scoped: a
    version-2 _production_ evidence artifact still parses under version 3, since the production
    branch never carries the key.
  - **BREAKING** sealed evaluator brief **1 → 2**. `principals` became required, carrying the
    contract's `testData.principals` names, sorted, as opaque labels with no credential value. It is
    not nullable; a contract declaring none produces `[]`.
  - **BREAKING** probe **1 → 2**. AD-9's `qualification` record, the per-class route and mutation
    and rollback evidence that lets a probe enter a sealed corpus, became required on every probe,
    which is what stops any version-1 probe from parsing. AD-40's `defectSignature`, the
    machine-readable interface kind, home operation, observable channel, and discriminating
    condition, became required on the `expectedClean: false` branch only, and a clean control
    carrying one is rejected. The key is what is mandatory there: `null` is a legal value and is
    what a `canary` carries, since a canary's job is to indict the fixture and it seeds no defect
    for a signature to describe.
  - **BREAKING** scoring policy **1 → 2**. `catchThreshold` became required: AD-7's trial-set reducer
    counts a probe as caught only when its caught-trial count is strictly greater than this fraction
    of its valid-trial count, so an exact tie never counts as caught. There is no schema default, so
    the value must be supplied. `schemas/scoring-policy.schema.json` ships in the tarball, so a
    policy document written against version 1 stops parsing.
- **The `schemaVersion` number gates nothing in either direction in v0, so none of these breaks
  announces itself as a version mismatch.** A pre-bump artifact is rejected for the required fields
  it lacks, and it surfaces as an ordinary schema parse failure; AD-28's `schema-version-mismatch`,
  the runtime-fault registry's dedicated code for exactly this, never fires on ingest. The reason is
  that v0 ships no ingest-side version comparison at all. The only comparison against a version a
  reader expects is `readMembers` in `core/lineage/chain.ts`, which takes its
  `acceptedSchemaVersion` from the caller and runs over artifacts that have already parsed. The one
  other comparison in the package, `reviseArtifact` in the same file, checks a revision body against
  its own parent on AD-29's mint path and throws a `TypeError`, so it is a programmer-error guard in
  neither code registry and never sees a caller's ingest. Both directions follow from that absence.
  An
  artifact carrying a _higher_ `schemaVersion` than the reader expects, but the right fields, parses
  and is accepted silently. So does a stale stamp in the other direction, and the package ships
  twenty live examples of it: the nineteen contracts under `corpus/dev/contracts/` and
  `corpus/dev/compile-seal-example/contract.json` each carry `schemaVersion: 1` against an
  eval-contract schema now at 3, satisfy that schema's version-3 shape in full, and ship in the
  tarball. The one lever a caller has is `validateLineageChain` in `core/lineage/chain.ts`:
  pass **your own** expected version as `acceptedSchemaVersion` and a chain member outside it throws
  `schema-version-mismatch`. Passing the artifact's own `schemaVersion` there makes the check
  tautological, which is what the repository's generated worked example does today.
- **BREAKING: scoring versions do not compare across this release.** Mode entering AD-11's identity
  inputs changes `ScoringVersionInputs`, so every scoring version computed before this release is
  non-comparable with every version after it. A stored version names five inputs where the current
  one names six, and `ScoringVersionInputs` is a closed object with no legacy branch, so a
  five-input record surfaces as an unnamed parse failure, with no signal naming the version gap as
  the cause. The artifact's own `comparabilityKey` and `strength.comparable` are a different axis:
  they say whether two results scored under the same version may be compared, and neither reports a
  version mismatch. Recompute before comparing anything against a stored version.
- **BREAKING: AD-5's compile-time failure-code registry moves from 21 entries to 23.** The two new
  codes are listed under **Added** above. This registry is one of the two code registries AD-11
  requires disclosed on release, and the enumeration is itself the caller-facing surface: an
  exhaustive match over it stops being exhaustive.
- **Unchanged in this release, stated so the silence is not read as an oversight.** The other code
  registry, AD-28's runtime faults, stays at its ten codes, and the three commands, their flags, and
  the exit-code table published in `0.1.0` are untouched; `score` is an addition beside them. Those
  are the remaining members of AD-11's caller-facing surface.

## [0.1.0] - 2026-08-28

### Added

- The library surface: `eval-quality` exports the contract schema, the oracle vocabulary, the
  compiler, `seal`, the pre-flight (`runPreflight`, `preflightFromObservations`), the diagnostics
  sink, `serializeArtifact`, and the artifact types. `eval-quality/adapters` carries the three
  reference adapter factories; `eval-quality/conformance` carries the port types and the
  conformance suite an adapter author runs against their own implementation.
- The `eval-quality` CLI with `compile`, `seal`, and `preflight`, each a single call into the
  library plus artifact serialization. Every command reads stdin when an input flag is left out,
  writes the artifact to stdout without `--out`, and keeps diagnostics on stderr. The exit-code
  ladder (`0` success, `1` CONCERNS promoted by `--strict`, `2` FAIL, `3` pre-flight did not pass,
  `4` structural failure, `5` runtime fault, `64` usage error) is published as part of the contract.
- The twelve generated JSON Schema documents at `eval-quality/schemas/*` and the stage-one
  development corpus at `eval-quality/corpus/*`, both shipped in the tarball.
- The package-boundary check (`npm run check:boundary`) proving the published tarball carries
  exactly the manifest fields, files, and subpaths the surface declares, and the dev-corpus drift
  check (`npm run check:corpus`).

### Changed

- `core/` is measured against a ninety-percent statement and branch coverage floor, and the floor
  gates `npm run validate`.
- `Scanner` in `core/canonical/scan-json.ts` assigns its fields explicitly so Node's type stripping
  can load every script that imports `core/canonical/`.

### Fixed

- The pre-flight reducer throws `port-contract-violation` on a repeated `probeId` instead of
  silently taking the last observation.
