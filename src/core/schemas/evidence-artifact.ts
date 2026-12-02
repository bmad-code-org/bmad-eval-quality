/** the scored output `emit` owns: outcomes, strength, and one verdict. */
import { z } from 'zod'
import { Severity } from './eval-contract.ts'
import { lineageFields } from './lineage.ts'
import {
	BehaviorId,
	Digest,
	FindingId,
	Identifier,
	OracleId,
	ProbeId,
	WaiverId,
} from './primitives.ts'
import {
	OracleDispositionValue,
	QuotedEvidence,
	RunMode,
} from './sealed-run-record.ts'
import { EvaluatorRecommendation, Verdict } from './verdict.ts'

/**
 * AD-6's closed twelve. Exported so a later reader can walk the list
 * directly, and asserted at twelve by a test: AD-6 says the set "stays closed
 * at twelve", so adding a thirteenth member means amending that AD first.
 */
export const OUTCOME_STATES = [
	'caught',
	'confirmed',
	'missed',
	'passed-clean-control',
	'false-positive',
	'abstained',
	'bypassed',
	'unreached',
	'oracle-error',
	'judge-error',
	'infrastructure-error',
	'not-applicable',
] as const

export const OutcomeState = z.enum(OUTCOME_STATES)

/** AD-33's closed three. */
export const CORROBORATION_VALUES = [
	'agrees',
	'disagrees',
	'not-evaluable',
] as const

export const Corroboration = z.enum(CORROBORATION_VALUES)

export type CheckResolutionValue = {
	resolution: 'true' | 'false' | 'insufficient-evidence'
	introductionCondition: 'empty-collection' | null
	children: CheckResolutionValue[]
}

/**
 * AD-4 requires that "each node's resolution and, where it is
 * `insufficient-evidence`, the introduction condition that fired, are recorded
 * in the evidence". A single verdict per oracle would erase that distinction,
 * so the record mirrors the oracle's own `check` tree. Self-referential, so
 * it carries `.meta({ id })`; without it the tree exports as a positional
 * `__schema0` that the published-schema drift check would pin.
 * `core/evaluate/resolution.ts` populates it.
 */
export const CheckResolution: z.ZodType<CheckResolutionValue> = z
	.lazy(() =>
		z.strictObject({
			resolution: z.enum(['true', 'false', 'insufficient-evidence']),
			introductionCondition: z.enum(['empty-collection']).nullable(),
			children: z.array(CheckResolution),
		}),
	)
	.meta({
		id: 'CheckResolution',
		description:
			"One node of an oracle's `check` tree as it resolved. AD-4's resolution is three-valued rather than two, and the introduction vocabulary has exactly one member because AD-4 closes the introduction set at one: an empty collection. `null` where the resolution is not `insufficient-evidence`. A leaf carries an empty `children` array.",
	})

/**
 * AD-11's identity inputs, transcribed so a reader can recompute the digest
 * and see what was compared (AD-8's "by digest and opaque reference, never
 * by content or path"). Named object rather than a concatenated tuple:
 * revision 1 let two conforming scorers compute different versions from
 * identical inputs if they hashed a different ordering. The scorer computes
 * the scoring version over this shape. Six now, not five: `mode` is owed
 * item 4's identity clause, superseding AD-11's original five-field
 * sentence.
 */
export const SCORING_VERSION_INPUT_NAMES = [
	'contractSchemaVersion',
	'corpusDigest',
	'fixtureDigest',
	'evaluatorConfigurationDigest',
	'scoringPolicyDigest',
	'mode',
] as const

export const ScoringVersionInputName = z.enum(SCORING_VERSION_INPUT_NAMES)

const SCORING_VERSION_MODE_DESCRIPTION =
	"Owed item 4's identity clause: mode enters AD-11's scoring version, superseding AD-11's five-field sentence. Read from the sealed run record, never re-derived, so two runs scored under one mode never collide with a version computed for the other. Required, not optional, which makes this the evidence artifact's `schemaVersion` 1 -> 2 BREAKING bump under AD-11, whose rule is that \"adding an optional field is a `schemaVersion` bump recorded in the field's own description; removing or retyping is breaking\". A version-1 artifact carries five scoring-version inputs where this one carries six, so it does not parse, and no version computed before the bump compares with one computed after it."

export const ScoringVersionInputs = z.strictObject({
	contractSchemaVersion: z.int().min(1),
	corpusDigest: Digest,
	fixtureDigest: Digest,
	evaluatorConfigurationDigest: Digest,
	scoringPolicyDigest: Digest,
	mode: RunMode.describe(SCORING_VERSION_MODE_DESCRIPTION),
})

/**
 * `scoringVersionInputs.mode` narrowed to the one value that agrees with
 * `EvidenceArtifact`'s own branch discriminant (AD-11, AD-32), rather than a
 * `.refine()` comparing the two fields. A refinement never exports, so the
 * published document would keep admitting the disagreement, and the
 * corpus-mutation generator synthesises witnesses for an untaken `oneOf`
 * branch straight from that branch's own JSON Schema with no knowledge of a
 * Zod-only cross-field rule -- verified: it produced two dozen genuine
 * `zod=false published=true` disagreements this way. Narrowing the schema
 * itself removes the gap at its source: a synthesised example for a
 * `const`-typed field can only be that one value.
 *
 * Two named consts rather than one generic builder: a `<M extends
 * RunModeValue>(mode: M)` helper builds each schema correctly, but TypeScript
 * fails to preserve the per-call-site literal through `EvidenceArtifact`'s
 * `z.discriminatedUnion` inference, so a fixture assigning the wrong branch's
 * `mode` here compiles instead of erroring. Two concrete literals close that
 * gap by construction; there is nothing generic left for the checker to lose.
 */
const productionScoringVersionInputs = ScoringVersionInputs.extend({
	mode: z.literal('production').describe(SCORING_VERSION_MODE_DESCRIPTION),
})

const contractScoringVersionInputs = ScoringVersionInputs.extend({
	mode: z
		.literal('contract-scoring')
		.describe(SCORING_VERSION_MODE_DESCRIPTION),
})

export const InvalidatedAttempt = z.strictObject({
	attempt: z.int().min(1),
	reason: z
		.string()
		.min(1)
		.describe(
			"AD-6 requires each attempt's reason. Non-empty: a reason that says nothing is not a reason, no AD-5 code names the condition, and the schema is therefore the enforcement point.",
		),
})

/** exported so the trial-set reducer names this shape without importing Zod. */
export type InvalidatedAttempt = z.infer<typeof InvalidatedAttempt>

/**
 * AD-6: "Every artifact records its trial count, its invalidated attempts, and
 * each attempt's reason, including on a PASS." None of the three is nullable,
 * because "including on a PASS" is exactly the case a nullable field would let
 * a producer skip.
 */
export const Trials = z.strictObject({
	declaredMinimum: z.int().min(1),
	completed: z.int().min(0),
	completedAttempts: z
		.array(z.int().min(1))
		.describe(
			'The trial identifiers retained from the scored records. Cross-field validation requires this set to agree exactly with completed and with every detailed outcome and selected vote when oracle evidence exists.',
		),
	invalidatedAttempts: z.array(InvalidatedAttempt),
})

/** exported so the ladder names this shape without importing Zod. */
export type Trials = z.infer<typeof Trials>

export const Outcome = z.strictObject({
	oracleId: OracleId,
	probeId: ProbeId.nullable(),
	state: OutcomeState.describe(
		"AD-6's closed twelve, assigned by AD-33. `not-applicable` is excluded from every count and is legal in exactly two cases: against an unexpired waiver, and against a probe AD-40 records as unexercised.",
	),
	severity: Severity,
	disposition: OracleDispositionValue.describe(
		"The evaluator's own statement, carried through from the run record's dispositions rather than re-derived. One vocabulary, spelled once, in the artifact the caller produces.",
	),
	resolvedFrom: FindingId.nullable().describe(
		'The finding this outcome resolved from, or `null` where no finding was cited. A finding citing no oracle is recorded in `uncitedFindings` rather than discarded or forced into a state.',
	),
	corroboration: Corroboration.describe(
		"AD-33's closed three. `not-evaluable` and AD-4's `insufficient-evidence` are DIFFERENT conditions and AD-33 forbids merging them: `not-evaluable` means the expression never ran, while `insufficient-evidence` means it ran to completion and found nothing to examine. That is why both vocabularies appear on one outcome, this field and `checkResolution`, rather than collapsing into one.",
	),
	selectedObservationIds: z
		.array(Identifier)
		.describe(
			'The cited observation identifiers AD-40 names as "what the witness match resolves against and what AD-33 records on the outcome". Recorded now rather than deferred: Owed item 2 is about selection DETERMINISM, meaning a monotonic sequence and a declared selector cardinality, which is a different question from whether the selection is recorded.',
		),
	checkResolution: CheckResolution.nullable().describe(
		"The oracle's `check` tree as it resolved, per AD-4. `null` for an oracle whose check never ran, which is the `not-evaluable` corroboration case; the two fields are read together and neither substitutes for the other.",
	),
})

/** exported so score can retain the per-oracle evidence shape without importing Zod. */
export type Outcome = z.infer<typeof Outcome>

export const TrialOutcome = Outcome.extend({
	trialIndex: z
		.int()
		.min(1)
		.describe(
			'The one-based trial that produced this oracle outcome. Required because a trial set may resolve the same oracle and probe differently across attempts.',
		),
	severity: Severity.describe(
		"The scored probe behavior's declared severity. The internal ladder may use a uniquely resolved finding's severity for its own verdict, while dominance compares the probe severity retained here and on ReducedProbeOutcome.",
	),
})

/** One detailed oracle outcome tied to the trial that produced it. */
export type TrialOutcome = z.infer<typeof TrialOutcome>

export const SelectedTrialVote = z.strictObject({
	trialIndex: z.int().min(1),
	state: OutcomeState,
})

/** The one outcome state selected to represent a probe in one trial. */
export type SelectedTrialVote = z.infer<typeof SelectedTrialVote>

const CLEAN_CONTROL_TOLERANCE_DESCRIPTION =
	"The scoring policy's `cleanControlTolerance`, recorded with the result it decided so a consumer can verify it without resolving the policy digest."

/**
 * The clean-control half of a reduction, present only when the scoring policy
 * declares `cleanControlTolerance` and the scored probe is a clean control.
 * `catchThreshold` reduces a seeded probe's trials to `caught`; this reduces a
 * clean control's trials to whether its false positives stay within the
 * declared tolerance. Absent, nothing about the reduction changed, so an
 * artifact scored under a policy without the field keeps its bytes.
 */
export const CleanControlReduction = z.strictObject({
	tolerance: z
		.number()
		.min(0)
		.lt(1)
		.describe(CLEAN_CONTROL_TOLERANCE_DESCRIPTION),
	falsePositiveTrials: z
		.array(z.int().min(1))
		.describe(
			"Every trial, ascending, in which at least one of the probe's oracles resolved `false-positive`. Every one of them is also in `outcomes` with its state unchanged: the tolerance moves the verdict, never the record.",
		),
	falsePositiveCount: z
		.int()
		.min(0)
		.describe('The length of `falsePositiveTrials`: the numerator.'),
	withinTolerance: z
		.boolean()
		.describe(
			"`true` when `validCount` is above zero, every trial in `falsePositiveTrials` cast a valid vote, and `falsePositiveCount / validCount <= tolerance`. A false positive in a trial whose vote is not valid cannot be weighed against the valid trials, so it keeps the zero tolerance. When `true`, the clean control's `false-positive` outcomes leave AD-21's behavioural-failure rows and are listed in the verdict basis as recorded conditions.",
		),
})

/** exported so score and the consistency check name this shape without importing Zod. */
export type CleanControlReduction = z.infer<typeof CleanControlReduction>

/**
 * AD-7's per-probe fold. This stays separate from `TrialOutcome`: disposition,
 * corroboration, citations, and check trees have no honest aggregate value
 * across trials, while the trial-set reducer has an exact aggregate result.
 */
export const ReducedProbeOutcome = z.strictObject({
	probeId: ProbeId,
	severity: Severity.describe(
		"The severity of the probe's declared behaviour, used by AD-7's severity-floor override.",
	),
	exercised: z.boolean(),
	caught: z.boolean(),
	catchThreshold: z
		.number()
		.min(0)
		.max(1)
		.describe(
			'The scoring-policy threshold used to derive caught from caughtCount / validCount. Recorded with the reduction so a consumer can verify the policy-dependent result without resolving the policy digest.',
		),
	trialVotes: z
		.array(SelectedTrialVote)
		.describe(
			'The selected one-vote-per-trial input to the reducer. Retained so every aggregate field and invalidated attempt can be recomputed exactly.',
		),
	validCount: z.int().min(0),
	caughtCount: z.int().min(0),
	invalidatedAttempts: z.array(InvalidatedAttempt),
	cleanControl: CleanControlReduction.optional().describe(
		'Present only when the scoring policy declares `cleanControlTolerance` and this probe is a clean control. Optional and additive, so the evidence artifact keeps `schemaVersion` 5 and an artifact scored without the policy field is byte-identical to one an earlier release wrote.',
	),
})

/** exported so the dominance comparator reads the reducer's public product. */
export type ReducedProbeOutcome = z.infer<typeof ReducedProbeOutcome>

export const CoverageGap = z.strictObject({
	rule: z
		.string()
		.min(1)
		.describe(
			'Opaque and deliberately not an enum, for the reason `Waiver.rule` is opaque: AD-20 enumerates its seven discipline rules in prose and assigns them no identifiers, so an enum here would be this schema minting the vocabulary AD-20 declined to.',
		),
	relevancePredicate: z.string().min(1),
	satisfactionPredicate: z.string().min(1),
	satisfied: z.boolean(),
	severity: Severity,
	waiverId: WaiverId.nullable().describe(
		"The contract waiver honoured over this gap, or `null` when none applies. A waiver applies when its `rule` names this gap's `rule` and its `expiresAt` falls after the scoring instant; an expired waiver reinstates its gap (AD-21). A waived gap stays in this list, so the record still shows the rule went unsatisfied, but it leaves AD-21's coverage-gap CONCERNS row. Required, not optional, which makes this the `schemaVersion` 4 -> 5 BREAKING bump under AD-11.",
	),
})

/** the record as a type, so `core/coverage/` names it without importing Zod. */
export type CoverageGap = z.infer<typeof CoverageGap>

/**
 * Owed item 5's record for an ingested `defect` finding citing no oracle:
 * AD-23 already retains the finding rather than discarding it, but nothing
 * downstream consumed it until this `schemaVersion`. Mirrors `CoverageGap`'s
 * shape and the `defect`-branch fields on `Finding` it is read from, but
 * carries no relevance or satisfaction predicate: AD-31's coverage gap is a
 * declaration AD-31 could not confirm was satisfied, while an uncited defect
 * finding is a runtime observation an evaluator made outside every declared
 * oracle, with no relevance predicate to name and no satisfaction predicate
 * that failed. This is the version-3 bump: required, not optional, per owed
 * item 5, so a producer that never emits it stops parsing rather than
 * silently under-reporting the gap.
 */
export const UncitedFindingGap = z.strictObject({
	findingId: FindingId,
	observationIds: z.array(Identifier).min(1),
	quotedEvidence: z.array(QuotedEvidence).min(1),
	severity: Severity,
})

/** exported so `core/score/ladder.ts` names this shape without importing Zod. */
export type UncitedFindingGap = z.infer<typeof UncitedFindingGap>

export const ClassStrength = z.strictObject({
	caught: z.int().min(0),
	exercised: z.int().min(0),
	rate: z
		.number()
		.min(0)
		.max(1)
		.nullable()
		.describe(
			'Nullable because `exercised` may be zero and a rate over an empty denominator is undefined rather than zero. There is no separate `rawCounts` block: AD-7 wants raw counts recorded alongside the rate so a consumer can recompute, and this entry already carries both; a second copy is one more thing to disagree with itself. That `rate` equals `caught` over `exercised` is a cross-field rule with no AD-5 code and is left to the scorer.',
		),
})

/** exported so the rate-vector builder names this shape without importing Zod. */
export type ClassStrength = z.infer<typeof ClassStrength>

/**
 * A fixed three-key object instead of a map keyed by probe class. AD-7 is
 * explicit that "canary probes and clean controls never enter the vector", so
 * the fourth class has no key here at all and its absence is structural.
 */
export const StrengthVector = z.strictObject({
	defect: ClassStrength.nullable(),
	gameability: ClassStrength.nullable(),
	'zero-action': ClassStrength.nullable(),
})

/** exported so the rate-vector builder names this shape without importing Zod. */
export type StrengthVector = z.infer<typeof StrengthVector>

export const Strength = z.strictObject({
	denominator: z
		.string()
		.min(1)
		.describe(
			'AD-7 requires the denominator to be named in the artifact "so two consumers cannot derive two different recalls".',
		),
	basis: z
		.enum(['measured', 'reconstructed'])
		.describe(
			'AD-40 forbids pooling a containment-reconstructed detection with a measured catch rate. Without this field the two are identical on disk and pooling is the default reading.',
		),
	vector: StrengthVector,
	comparable: z
		.boolean()
		.describe(
			"AD-21: a run that resolved `unreached` or completed fewer trials than the policy's declared minimum marks the vector non-comparable rather than silently comparing it.",
		),
	note: z.string().nullable(),
	cleanControl: z
		.strictObject({
			tolerance: z
				.number()
				.min(0)
				.lt(1)
				.describe(CLEAN_CONTROL_TOLERANCE_DESCRIPTION),
			falsePositiveCount: z.int().min(0),
			validCount: z.int().min(0),
			withinTolerance: z.boolean(),
		})
		.optional()
		.describe(
			"The clean control's counts beside the vector it never enters (AD-7): how many of its valid trials carried a false positive, and whether that stays within the scoring policy's `cleanControlTolerance`. Copied from the reduction's `cleanControl` and present exactly when it is.",
		),
})

/** exported so the dominance comparator names this shape without importing Zod. */
export type Strength = z.infer<typeof Strength>

/**
 * AD-12's three named checks, transcribed from the same sentence the field
 * comes from: the package "validates a caller-presented lineage chain (length
 * consistent with the declared revision, no repeated digest, no gap) and
 * emits evidence of compliance." A single boolean would tell a reader a chain
 * failed without saying which of three ways, on an artifact whose purpose is
 * to be read. AD-21's FAIL rung reads the conjunction.
 */
export const LineageChain = z.strictObject({
	lengthConsistent: z.boolean(),
	noRepeatedDigest: z.boolean(),
	noGap: z.boolean(),
})

/** Exported for `core/lineage/chain.ts`, which computes these three. */
export type LineageChain = z.infer<typeof LineageChain>

export const Remediation = z.strictObject({
	revisionCount: z
		.int()
		.min(0)
		.describe(
			"AD-12's REMEDIATION count, meaning how many times the contract was revised in response to results, and NOT AD-29's lineage `revisionCount` at the root of this artifact. The two are distinguished only by nesting, so both descriptions say so.",
		),
	cap: z.int().min(0),
	capSource: z
		.literal('caller-attested')
		.describe(
			'A literal because AD-12 states the package validates the cap rather than enforcing it. There is no second legal value, and inventing one would claim an enforcement the architecture disclaims.',
		),
	lineageChain: LineageChain,
})

/**
 * The oracles a probe was scored against when the caller declared the probe's
 * own scope (`score --oracle-scope probe`). Present only then, so an artifact
 * scored against every oracle keeps its bytes.
 */
export const OracleScope = z.strictObject({
	behaviorIds: z
		.array(BehaviorId)
		.min(1)
		.describe(
			"The behaviours the probe discharges, ascending: its own `behaviorId` and each seeded defect's. The scope is derived from these and from nothing the caller names, so a caller cannot choose which oracles a probe answers to.",
		),
	scoredOracleIds: z
		.array(OracleId)
		.min(1)
		.describe(
			'The oracles those behaviours list, ascending: the only oracles with entries in `outcomes`.',
		),
	outOfScopeOracleIds: z
		.array(OracleId)
		.describe(
			'Every other oracle the contract declares, ascending. They were deliberately not run for this probe, so they resolve no state: not `unreached`, which AD-21 reads as a declared step the evaluator failed to produce. They move neither the verdict nor `strength.comparable`.',
		),
})

/** exported so emit names this shape without importing Zod. */
export type OracleScope = z.infer<typeof OracleScope>

// Common to both modes. AD-21 separates only the verdict fields; everything a
// reader needs to audit the run is on both.
const evidenceCommonFields = {
	...lineageFields,
	runId: z.string().min(1),
	scoredProbeId: ProbeId.describe(
		'The probe this artifact scored. Retained independently of reducedProbeOutcomes so a no-oracle probe still has a verifiable reduction identity.',
	),
	scoringVersion: Digest.describe(
		'AD-11: computed by the scorer over the six named inputs below and never caller-supplied.',
	),
	scoringVersionInputs: ScoringVersionInputs,
	comparabilityKey: Digest.describe(
		"AD-7's declared key, computed by `emit` over the scoring policy digest and the sorted list of admitted probe identifiers. AD-7 words it as the scoring policy digest plus the corpus digest restricted to the probes both results cover, and that identifier list is what the restriction resolves to: the corpus digest bytes are not an input, so two results over one scoring policy and one admitted set share a key whatever corpus each was attested against. Deliberately weaker than the scoring version, so adding a probe narrows a comparison rather than voiding every prior result.",
	),
	excludedProbeIds: z
		.array(ProbeId)
		.describe(
			'The probes a narrowed comparison excluded, per AD-7. Empty is the ordinary case.',
		),
	exitCode: z
		.int()
		.describe(
			"AD-21's exit code for the verdict this artifact carries. Recorded rather than derived at read time so the artifact and the process agree.",
		),
	verdictBasis: z
		.array(z.string().min(1))
		.describe(
			"Every condition that fired, in AD-21 terms. Free text by design: the rungs are prose in AD-21 and assigning them identifiers would be minting a vocabulary that AD has not. Each member is non-empty, on the same reasoning that `InvalidatedAttempt.reason` is: a condition that names itself with nothing has not been recorded. An empty array is legal and is what a PASS with no firing condition carries. A recorded condition, a clean control's false positive within the scoring policy's `cleanControlTolerance`, is listed after the conditions of the rung that decided, whatever that rung is, PASS included, because it moved nothing and still happened.",
		),
	callerAttestedInputs: z
		.array(ScoringVersionInputName)
		.describe(
			'Which of the six scoring-version inputs were caller-attested rather than computed by this package. An enum over the six key names rather than free strings, because AD-32 requires the artifact to state *which* inputs were attested and an unconstrained string cannot be checked against anything. AD-11 names three of the six as caller-attested; the enum admits any subset so a stricter or looser integration stays representable. `mode` is the one member that is not a choice: `ScoringVersionInputs.mode` is read from the sealed run record and never re-derived, so a list omitting it is a misdeclaration rather than a stricter integration. The schema admits that shape and the constraint ledger records why; `core/emit` always names it.',
		),
	trials: Trials,
	outcomes: z
		.array(TrialOutcome)
		.describe(
			'Detailed oracle outcomes for every trial. Each entry carries its trialIndex; several entries may share a probeId because aggregation belongs to reducedProbeOutcomes. The trialIndex is required, which is one half of the EvidenceArtifact schemaVersion 3 -> 4 BREAKING bump.',
		),
	reducedProbeOutcomes: z
		.array(ReducedProbeOutcome)
		.describe(
			'One trial-set reduction per probe. AD-7 dominance reads this field, while outcomes retains the per-trial evidence that produced it. This field is required, which is the other half of the EvidenceArtifact schemaVersion 3 -> 4 BREAKING bump; a version-3 artifact cannot silently expose its first trial as the aggregate result.',
		),
	uncitedFindings: z
		.array(FindingId)
		.describe(
			'Findings citing no oracle, retained rather than discarded or forced into a state, per AD-33. Discarding them would hide exactly the evaluator-chosen detection AD-23 exists to preserve.',
		),
	coverageGaps: z.array(CoverageGap),
	strength: Strength,
	remediation: Remediation,
	oracleScope: OracleScope.optional().describe(
		"Present only when the caller scored the probe against its own behaviours' oracles. Optional and additive, so the evidence artifact keeps `schemaVersion` 5.",
	),
}

/**
 * The evidence version `emit` stamps, and the single place that number is
 * written. It was a literal inside `emit`'s own assembly, so the value a
 * consumer needed sat in a stage rather than beside the shape it names.
 *
 * `5` on four recorded bumps: `mode` made it 2, `uncitedFindingGaps` made
 * it 3, the required per-trial and reduced per-probe outcome split made
 * it 4, and the required `CoverageGap.waiverId` made it 5. Version 3
 * outcomes carried no trial identity and exposed several entries for one
 * probe to a comparator that needs one reduced result. Version 4 gaps could
 * not say a contract waiver covered them, so a waived rule still held the
 * verdict at CONCERNS.
 */
export const EVIDENCE_ARTIFACT_SCHEMA_VERSION = 5

/**
 * A discriminated union, because AD-21 requires that no shape hold a
 * production verdict and a contract verdict at once, with neither mode able
 * to read a field as the other's.
 */
export const EvidenceArtifact = z
	.discriminatedUnion('mode', [
		z
			.strictObject({
				...evidenceCommonFields,
				scoringVersionInputs: productionScoringVersionInputs,
				mode: z.literal('production'),
				productionVerdict: Verdict,
			})
			.describe(
				"Production mode: the verdict is about the system under test, and an ingested evaluator recommendation promotes as AD-21's ladder describes.",
			),
		z
			.strictObject({
				...evidenceCommonFields,
				scoringVersionInputs: contractScoringVersionInputs,
				mode: z.literal('contract-scoring'),
				contractVerdict: Verdict,
				uncitedFindingGaps: z
					.array(UncitedFindingGap)
					.describe(
						"Owed item 5's rung record, contract-scoring only: one entry per uncited `defect` finding, per `core/score/outcome.ts`'s `uncitedDefectFindingGaps`. Required, not optional, which makes this the `schemaVersion` 2 -> 3 BREAKING bump under AD-11: an empty array is legal and is what a run with no uncited defect finding carries, but the key itself must be present. Never on the production branch, where the ladder signal alone is enough and this key would fail `strictObject`'s `unrecognized_keys` rule.",
					),
				systemRecommendationRecorded: EvaluatorRecommendation.describe(
					"The evaluator's recommendation about the SYSTEM, recorded and never promoted. On a knowingly defective probe a system-directed FAIL is an input rather than a signal about the contract.",
				),
				systemRecommendationNote: z.string().nullable(),
			})
			.describe(
				"Contract-scoring mode: the verdict is about the contract, and the evaluator's recommendation about the system is recorded beside it rather than promoted.",
			),
	])
	.meta({
		id: 'EvidenceArtifact',
		description:
			'The scored output, owned by `emit` per AD-24, with no prior art; `score` produces the outcome and verdict values it serializes. The two modes are separate branches because AD-21 requires that the production verdict and the contract verdict never share a field. Mode is no longer first stated here: the Sealed Run Record now carries a required `mode`, where AD-21\'s "fixed before ingest" puts it, so this artifact restates a mode the sealed record already fixed and is never the source. Owed item 4 is closed as of this schemaVersion: `mode` is `ScoringVersionInputs`\'s sixth field, `core/score/ladder.ts` carries `ProductionAssessment`/`ContractAssessment` and their own total ladders, and `core/score/mode-agreement.ts` rejects a `production` record paired with a `contract-scoring` artifact in both directions as an AD-32 cross-artifact disagreement. That check is a hand-written function at the assembly boundary rather than a schema refinement, since no single schema sees both artifacts; `emit` is its one caller, immediately before returning the artifact it just built. Owed item 5 is closed as of this schemaVersion too: the contract-scoring branch carries a required `uncitedFindingGaps`, and both ladders in `core/score/ladder.ts` gain a shared `uncited-defect-finding` CONCERNS row over `AssessmentCommon.uncitedDefectFindings`, so an ingested defect finding citing no oracle now resolves at least CONCERNS instead of routing nowhere.',
	})

export type EvidenceArtifact = z.infer<typeof EvidenceArtifact>
