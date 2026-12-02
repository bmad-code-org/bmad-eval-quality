/**
 * AD-34's stage-shape vocabulary. Two conformance types pin the exact shapes
 * of `compile` and `seal`; four generic types cover the rest -- the
 * conditional plan/reduce pair, which `preflight` implements, `IngestStage`,
 * generic over the one product it owns, and `ScoreStage`, generic over both
 * the trial set's element type and the product it owns.
 *
 * AD-24's six-stage input/output/owner/lineage table lives in
 * `core/lineage/stage-table.ts`. This file holds the stage *shapes* TypeScript
 * checks an implementation against; that one holds the *table* AD-24 fixes.
 * Neither imports the other.
 */
import type { EvalContract } from './schemas/eval-contract.ts'
import type { EvaluatorConfiguration } from './schemas/evaluator-configuration.ts'
import type { EvidenceArtifact } from './schemas/evidence-artifact.ts'
import type { IsolationManifest } from './schemas/isolation-manifest.ts'
import type { PreflightVerdict } from './schemas/preflight-verdict.ts'
import type { Probe } from './schemas/probe.ts'
import type { ScoringPolicy } from './schemas/scoring-policy.ts'
import type { SealedEvaluatorBrief } from './schemas/sealed-evaluator-brief.ts'
import type { SealedRunRecord } from './schemas/sealed-run-record.ts'
import type {
	StrengthAggregate,
	StrengthFloors,
} from './schemas/strength-aggregate.ts'
import type { WaiverStateValue } from './score/outcome.ts'

/** The core compile stage's one runtime option. Core behavior never depends on an implicit configuration source (AD-1), so this is required; `application/compile.ts` is the only caller that supplies a default. */
export type CompileOptions = {
	readonly strict: boolean
}

/** `core/compile/compile.ts`'s exact conformance shape. */
export type CompileStage = (
	contract: EvalContract,
	options: CompileOptions,
) => EvalContract

/** `core/seal/seal.ts`'s exact conformance shape. */
export type SealStage = (contract: EvalContract) => SealedEvaluatorBrief

/**
 * A stage's pure planning half: artifacts in, a request description out.
 * AD-34 makes this pair conditional on a stage needing external observation.
 * Compile and seal need none, so neither implements this; pre-flight does, and
 * `core/preflight/plan.ts` and `core/preflight/reduce.ts` are the pair that
 * satisfies these two types.
 */
export type PlanStage<InputArtifact, RequestDescription> = (
	input: InputArtifact,
) => RequestDescription

/** A stage's pure reducing half: the plan plus the observations a port produced, reduced to the next artifact. */
export type ReduceStage<RequestDescription, Observation, OutputArtifact> = (
	plan: RequestDescription,
	observations: Observation,
) => OutputArtifact

/**
 * The ingest stage: the three artifacts AD-24's table declares as its inputs,
 * validated into the internal product it owns. `core/ingest/ingest.ts`
 * implements it.
 *
 * Three parameters and no fourth. AD-24 names `mode` as a value input and the
 * sealed run record is where mode is read from, so restating it as an argument
 * would create a disagreement case the design has no rule for.
 *
 * The manifest and the evaluator configuration both admit `null` because AD-16
 * and AD-24 each make an absent artifact a condition this stage records rather
 * than a shape a caller may not present. Their other shared clause, incomplete,
 * is a schema rejection raised before this stage sees anything.
 *
 * Generic over the product for the same reason `ReduceStage` is: a concrete
 * return type would import from `core/ingest/`, which imports this file back.
 */
export type IngestStage<Product> = (
	record: SealedRunRecord,
	manifest: IsolationManifest | null,
	configuration: EvaluatorConfiguration | null,
) => Product

/**
 * The score stage: `STAGE_SIGNATURES.score`'s five declared artifact inputs,
 * plus the two caller-supplied value parameters neither the trial set nor
 * any declared input carries a source for (`score.ts`'s own Boundaries:
 * `waiver` mirrors `outcome.ts:58-61`'s AD-5 expiry citation, and
 * `evaluationFault` has no citation anywhere and is recorded as a genuine
 * gap this parameter closes), plus the optional `designatedOracleId`, the
 * caller's own pairing of the probe with one of its behavior's oracles, and
 * the optional `oracleScope`, the caller's declaration that it ran only the
 * probe's own behaviours.
 *
 * Generic over both the trial set's element type and the owned product, for
 * the same reason `IngestStage` is generic over its product: a concrete
 * `ValidatedObservations` here would import `core/ingest/ingest.ts`, and a
 * concrete `ScoredOutcomesAndVerdict` would import `core/score/score.ts`,
 * either of which imports this file back to type itself.
 */
export type ScoreStage<Trials, Product> = (
	contract: EvalContract,
	trials: readonly Trials[],
	probe: Probe,
	preflightVerdict: PreflightVerdict,
	policy: ScoringPolicy,
	waiver: WaiverStateValue,
	evaluationFault: boolean,
	/** The RFC 3339 scoring instant a contract waiver's `expiresAt` is tested against. `core/` reads no clock (AD-1), so the caller reads one. */
	scoredAt: string,
	/** Present, it replaces the pairing derived from the probe's behavior; absent, a behavior listing exactly one oracle designates it and any other count designates none. */
	designatedOracleId?: string,
	/** `probe` scores the probe against the oracles of the behaviours it discharges and records every other oracle as out of scope; absent or `contract`, every declared oracle. */
	oracleScope?: 'contract' | 'probe',
) => Product

/**
 * The emit stage: `STAGE_SIGNATURES.emit`'s one declared artifact input plus
 * the three caller-attested AD-11 digests, minting the `EvidenceArtifact`
 * neither `score` nor any earlier stage can construct alone. One generic
 * parameter, not two: `EvidenceArtifact` is imported concretely here, the
 * same way this file already imports several other concrete schema types
 * above, so importing one more from the same directory opens no cycle;
 * only the input (`ScoredOutcomesAndVerdict`, defined in
 * `core/score/score.ts`) needs genericity, for the same import-cycle reason
 * `IngestStage`/`ScoreStage` are generic over theirs.
 *
 * The three digests are plain `string` rather than a `Digest` type: no
 * `core/schemas` module exports a bare TypeScript `Digest` type, only the
 * Zod schema, and `EvidenceArtifact`'s own parse is where their AD-27 shape
 * is actually enforced.
 */
export type EmitStage<Input> = (
	scored: Input,
	corpusDigest: string,
	fixtureDigest: string,
	evaluatorConfigurationDigest: string,
) => EvidenceArtifact

/**
 * The aggregate stage: `STAGE_SIGNATURES.aggregate` declares two artifact
 * inputs, the evidence artifact (read once per probe of a run) and the scoring
 * policy the run was scored under, which every input is verified against, plus
 * one value input: the adopter's declared per-class floors, which no artifact
 * carries. The engine version it records is the package's own constant.
 * Everything is concrete, since no cycle opens: this file already imports
 * `EvidenceArtifact`.
 */
export type AggregateStage = (
	evidence: readonly EvidenceArtifact[],
	floors: StrengthFloors,
	policy: ScoringPolicy,
) => StrengthAggregate
