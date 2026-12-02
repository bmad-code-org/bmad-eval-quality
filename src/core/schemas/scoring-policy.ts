/** the published policy artifact the scorer reads its thresholds from. */
import { z } from 'zod'
import { Severity } from './eval-contract.ts'
import { lineageFields } from './lineage.ts'
import { Identifier } from './primitives.ts'

/**
 * The policy version this build accepts. No stage writes one, so a caller
 * publishing a policy document had no value to read and transcribed the
 * number.
 *
 * `2` because `catchThreshold` became required with no default, which the
 * field's own description below records; a version-1 document omits it and
 * fails to parse, which is the predecessor shape the parse-behaviour case is
 * built on.
 */
export const SCORING_POLICY_SCHEMA_VERSION = 2

/**
 * A published artifact rather than constants, per the Consistency
 * Conventions, so "the default" has an identity a no-op edit cannot move.
 * No `.default()` anywhere: it would diverge the input- and output-mode
 * exports by dropping the key from `required` only in input mode. `strictMode`
 * and `corpusLocation` are deliberately absent: AD-14 fixes strict mode as a
 * CLI flag and AD-8 puts the corpus behind `CorpusPort`, so either would give
 * one concern two homes.
 */
export const ScoringPolicy = z
	.strictObject({
		...lineageFields,
		policyId: Identifier,
		severityFloor: Severity.describe(
			'AD-21 routes on this: a behavioural failure at or above the floor is FAIL and one below it is CONCERNS, and AD-7 makes it the one severity that constrains the dominance relation.',
		),
		confidenceThreshold: z
			.number()
			.min(0)
			.max(1)
			.describe(
				'The same closed unit interval a finding\'s `confidence` uses. AD-21\'s "a finding whose confidence falls below the policy threshold" compares the two, and two different scales would make that comparison meaningless.',
			),
		catchThreshold: z
			.number()
			.min(0)
			.max(1)
			.describe(
				'AD-7\'s trial-set reducer: a probe counts as caught only when its caught-trial count is strictly greater than this fraction of its valid-trial count, so an exact tie never counts as caught. The published default artifact carries 0.5, the pre-registered "at least two catches in three valid repetitions" read at a valid count of three. No `.default()`, on the same reasoning `confidenceThreshold` gives. Required, not optional, which makes this the scoring policy\'s `schemaVersion` 1 -> 2 BREAKING bump under AD-11, whose rule is that "adding an optional field is a `schemaVersion` bump recorded in the field\'s own description; removing or retyping is breaking". With no default to fill it in, every version-1 policy document fails to parse.',
			),
		cleanControlTolerance: z
			.number()
			.min(0)
			.lt(1)
			.optional()
			.describe(
				"The clean-control counterpart of `catchThreshold`, for a nondeterministic target that answers a clean case wrongly some of the time. A clean control's `false-positive` outcomes stop moving the verdict when the trials carrying one are at most this fraction of its valid trials: `falsePositiveCount / validCount <= cleanControlTolerance`, at or below, where `catchThreshold` is strictly above. The outcomes keep their state, the verdict basis lists each one, and the reduction and the strength block carry the counts. Absent, a clean control tolerates no false positive, which is the behaviour before this field existed, so a policy without it scores and digests exactly as before. Below 1, because a tolerance of every trial would leave a clean control unable to fail. Optional and additive, so the policy keeps `schemaVersion` 2 on the precedent `McpProbeObservation.exitCode` set: a reader that predates the field refuses a document carrying it as an unrecognized key, and never scores it under zero tolerance.",
			),
		minimumTrialCount: z
			.int()
			.min(1)
			.describe(
				'AD-6: repeated runs are trials, never retries. The published default artifact carries 3, "because that is what the instrument behind the measured effect used"; that number is recorded here and is deliberately not a schema default.',
			),
		reExecutionCap: z
			.int()
			.min(0)
			.describe(
				'AD-6: exceeding the cap resolves under AD-21 as a statement that the harness is unfit, never that the contract is weak. The published default artifact carries 2.',
			),
		remediationCap: z
			.int()
			.min(0)
			.describe(
				"AD-12's remediation cap. The published default artifact carries 3. AD-12 states the package validates rather than enforces it, which is why the Evidence Artifact records the cap's source as caller-attested.",
			),
		regexMatchStepBudget: z
			.int()
			.min(1)
			.describe(
				'AD-4: a regex budget breach is a budget-exhausted fault. The budget bounds both a preliminary quantifier-count times input-length estimate and interpreted matching work: node visits, repetition iterations, and endpoint-set merges. Parsing is separately bounded to 4096 source code units and 64 group levels. Native RegExp evaluates only one-character atoms and anchors. Nested quantifiers remain rejected unconditionally. The published default artifact carries 1000000.',
			),
	})
	.meta({
		id: 'ScoringPolicy',
		description:
			'The scoring policy, with no prior art. It carries the severity floor, confidence threshold, catch threshold, an optional clean-control tolerance, minimum trial count, re-execution cap, remediation cap, and a regex match-step budget that AD-6, AD-7, AD-12, AD-4, and AD-21 read, and its digest is one of the six named inputs to AD-11\'s scoring version. It is a published artifact rather than a set of constants so that "the default" has an identity a result can name by digest.',
	})

export type ScoringPolicy = z.infer<typeof ScoringPolicy>
