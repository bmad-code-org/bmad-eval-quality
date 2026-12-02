/**
 * One clean, self-consistent fixture chain for `runScore`, reused by
 * `tests/application/score.test.ts` and `tests/cli/run.test.ts` alike: a
 * `SealedRunRecord` that `ingest`s to zero conditions and `score`s PASS with
 * an empty basis, matching `tests/score/score.test.ts`'s own
 * `cleanTrial`/`baseContract` recipe one layer up through `ingest`.
 *
 * `behaviors[0].severity` is `'low'`, deliberately below the default
 * `severityFloor` ("material") on `scoringPolicyFixture` below, so the clean
 * case resolves PASS and a caller-lowered floor resolves CONCERNS instead.
 */
import {
	digestArtifact,
	digestBytes,
} from '../../../src/core/canonical/digest.ts'
import type { EvalContract } from '../../../src/core/schemas/eval-contract.ts'
import type { EvaluatorConfiguration } from '../../../src/core/schemas/evaluator-configuration.ts'
import type { IsolationManifest } from '../../../src/core/schemas/isolation-manifest.ts'
import type { PreflightVerdict } from '../../../src/core/schemas/preflight-verdict.ts'
import type { PrivateArtifactManifest } from '../../../src/core/schemas/private-artifact-manifest.ts'
import type { Probe } from '../../../src/core/schemas/probe.ts'
import type { ScoringPolicy } from '../../../src/core/schemas/scoring-policy.ts'
import type { SealedRunRecord } from '../../../src/core/schemas/sealed-run-record.ts'
import {
	defectFinding,
	defectFired,
	notesInterface,
	qualifiedProbe,
} from '../../score/fixtures/probe-witness.ts'

export const corpusDigestFixture =
	'sha256:0000000000000000000000000000000000000000000000000000000000000030'

export const isolationManifestBytes = new TextEncoder().encode(
	'fixture isolation manifest bytes',
)
export const isolationManifestBytesDigest = digestBytes(isolationManifestBytes)
export const privateEntryBytes = new TextEncoder().encode(
	'fixture private entry bytes',
)
export const privateEntryBytesDigest = digestBytes(privateEntryBytes)

export const scoreContractFixture: EvalContract = {
	schemaVersion: 7,
	parentDigest: null,
	revisionCount: 0,
	contractId: 'score-command-contract',
	sourceSpecDigest: null,
	behaviors: [
		{
			id: 'B-001',
			description: 'Creating a note with a string title succeeds.',
			severity: 'low',
			observableSuccessCriterion: 'A 200 response to POST /notes.',
			requirementLinks: [],
			riskLinks: [],
			oracles: ['O-001'],
		},
	],
	oracles: [
		{
			id: 'O-001',
			direction: null,
			check: {
				op: 'equality',
				operands: [
					{ pointer: '/interactions/create/response-status' },
					{ literal: 200 },
				],
			},
			polarity: 'expects-hold',
			commentary: null,
		},
	],
	rubrics: [],
	waivers: [],
	permittedInterfaces: [notesInterface],
	referenceSets: null,
	siblingGroups: null,
	interactionPlan: [
		{
			stepId: 'create',
			interfaceId: 'notes-api',
			operationId: 'create-note',
			inputBinding: {
				path: null,
				query: null,
				header: null,
				body: { title: { matcher: 'any' } },
			},
			after: null,
			cardinality: 'exactly-one',
		},
	],
	scopedResources: null,
	forbiddenInputs: [],
	testData: { setup: null, cleanup: null, principals: null, resources: null },
	budgets: { maxToolCalls: 0, maxWallClockMinutes: 0, maxCostUsd: '0' },
	safetyLimits: [],
	requiredEvidence: [],
	probeStepBound: null,
	fixtureReset: null,
}

// `qualifiedProbe`'s own `probeId` ("P-901") is not schema-valid `ProbeId`
// shape (`^P-[0-9]{3,}$`); `tests/emit/emit.test.ts` hits the identical gap
// and overrides it the same way (deferred-work.md's routed, unassigned entry
// from the emit stage's own review).
export const scoreProbeFixture: Probe = { ...qualifiedProbe, probeId: 'P-001' }

/**
 * The same probe with its signature dropped. `probeClass` stays `defect`, so
 * AD-9's gate rejects it under `signature-absent`: the schema admits the shape
 * (the union-level refinement Zod would need exports as nothing, per
 * `constraint-ledger.ts`), and the reason is the gate's to report.
 */
export const unqualifiedProbeFixture: Probe = {
	...scoreProbeFixture,
	defectSignature: null,
}

export const evaluatorConfigurationFixture: EvaluatorConfiguration = {
	schemaVersion: 1,
	parentDigest: null,
	revisionCount: 0,
	sealedBriefDigest:
		'sha256:0000000000000000000000000000000000000000000000000000000000000010',
	evaluatorIdentity: 'opaque:evaluator-1',
	modelSnapshot: 'model-snapshot-1',
	systemPromptDigest:
		'sha256:0000000000000000000000000000000000000000000000000000000000000011',
	decodingParameters: { temperature: 0 },
	toolInventory: [],
	permissionInventory: [],
	budgets: { maxToolCalls: 1, maxWallClockMinutes: 1, maxCostUsd: '1' },
	seed: 1,
	judgeConfiguration: null,
}
export const evaluatorConfigurationDigestFixture = digestArtifact(
	evaluatorConfigurationFixture,
	'EvaluatorConfiguration',
)

const scoreContractDigestFixture = digestArtifact(
	scoreContractFixture,
	'EvalContract',
)

/** The withheld shape for every one of AD-16's seven forbidden inputs. */
const withheld = { withheld: true, note: null }

export const isolationManifestFixtureForScore: IsolationManifest = {
	schemaVersion: 1,
	parentDigest: null,
	revisionCount: 0,
	runId: 'run-1',
	contractId: 'score-command-contract',
	conditionArm: 'independent',
	modelSnapshot: 'model-snapshot-1',
	systemPromptDigest:
		'sha256:0000000000000000000000000000000000000000000000000000000000000012',
	contractDigest: scoreContractDigestFixture,
	evaluatorConfigurationDigest: evaluatorConfigurationDigestFixture,
	workspaceIdentity: 'workspace-1',
	allowedMounts: [],
	observedMounts: [],
	networkAllowlist: [],
	observedNetworkTargets: [],
	toolAllowlist: [],
	observedToolCalls: [],
	resourceCeilings: {
		maxToolCalls: 1,
		maxInputTokens: 1,
		maxOutputTokens: 1,
		maxWallClockMinutes: 1,
		maxCostUsd: '1',
	},
	actualResourceUse: {
		toolCalls: 0,
		inputTokens: 0,
		outputTokens: 0,
		wallClockSeconds: 0,
		costUsd: '0',
	},
	forbiddenInputAccounting: {
		'original-spec': withheld,
		'source-code': withheld,
		repository: withheld,
		'builder-transcript': withheld,
		'implementation-logs': withheld,
		'comparator-results': withheld,
		'human-labels': withheld,
	},
	violation: null,
}

/** The clean record: one observation satisfying O-001's check, `held`, no findings, no conditions. */
export const sealedRunRecordFixtureForScore: SealedRunRecord = {
	schemaVersion: 8,
	parentDigest: null,
	revisionCount: 0,
	runId: 'run-1',
	conditionArm: 'independent',
	mode: 'production',
	trialIndex: 1,
	contractDigest: scoreContractDigestFixture,
	sealedBriefDigest:
		'sha256:0000000000000000000000000000000000000000000000000000000000000013',
	evaluatorConfigurationDigest: evaluatorConfigurationDigestFixture,
	evaluatorRecommendation: 'PASS',
	oracleDispositions: [
		{
			oracleId: 'O-001',
			disposition: 'held',
			observationIds: ['obs-1'],
			note: null,
		},
	],
	findings: [],
	observations: [
		{
			observationId: 'obs-1',
			sequence: 1,
			interfaceId: 'notes-api',
			operationId: 'create-note',
			provenance: 'evaluator-chosen',
			principal: null,
			callInputs: {
				bodyEncoding: null,
				path: null,
				query: null,
				header: null,
				body: { title: 'ok' },
				argument: null,
				option: null,
				environment: null,
				stdin: null,
				arguments: null,
			},
			responseBody: { ok: true },
			responseHeaders: null,
			responseStatus: 200,
			stdout: { kind: 'absent' },
			stderr: { kind: 'absent' },
			exitCode: null,
			artifacts: {},
		},
	],
	judgeResults: [],
	actionsArtifact: {
		storage: 'public',
		path: 'evidence/actions.jsonl',
		privateRef: null,
		digest:
			'sha256:0000000000000000000000000000000000000000000000000000000000000014',
	},
	isolationManifestArtifact: {
		storage: 'private',
		path: null,
		privateRef: 'opaque:isolation-manifest-1',
		digest: isolationManifestBytesDigest,
	},
	resourceUse: {
		toolCalls: 0,
		inputTokens: 0,
		outputTokens: 0,
		wallClockSeconds: 0,
		costUsd: '0',
	},
	evidenceDisclosure: { truncationBound: null, reportedIncomplete: false },
}

export const scoringPolicyFixtureForScore: ScoringPolicy = {
	schemaVersion: 2,
	parentDigest: null,
	revisionCount: 0,
	policyId: 'score-command-policy',
	severityFloor: 'material',
	confidenceThreshold: 0.5,
	catchThreshold: 0.5,
	minimumTrialCount: 1,
	reExecutionCap: 2,
	remediationCap: 3,
	regexMatchStepBudget: 1_000_000,
}

export const passingPreflightVerdictForScore: PreflightVerdict = {
	schemaVersion: 2,
	parentDigest: null,
	revisionCount: 0,
	runId: 'run-1',
	fixtureDigest:
		'sha256:0000000000000000000000000000000000000000000000000000000000000015',
	passed: true,
	checks: [],
}

export const privateArtifactManifestFixtureForScore: PrivateArtifactManifest = {
	schemaVersion: 1,
	parentDigest: null,
	revisionCount: 0,
	entries: [
		{
			privateRef: 'opaque:private-entry-1',
			digest: privateEntryBytesDigest,
			artifactKind: 'raw-trace',
			publicSafeRunId: 'run-1',
			sanitizationPolicy: null,
		},
	],
}

/**
 * The same chain for a behavior that lists two oracles, the shape a run holding
 * a development and a held-out oracle on one behavior produces. The record
 * carries the seeded defect firing (`obs-2`, a 500) and one defect finding
 * that cites O-002 alone, so O-002 is the oracle that catches. With no
 * designation neither oracle receives the probe's witness and the vote falls
 * to O-001, the first oracle, which confirms: the probe scores `caught: false`.
 * Designating O-002 gives it the witness and the probe scores `caught: true`.
 */
const twoOracleBase = scoreContractFixture.oracles[0]
if (twoOracleBase === undefined) {
	throw new Error('scoreContractFixture declares no oracle')
}
export const twoOracleScoreContractFixture: EvalContract = {
	...scoreContractFixture,
	behaviors: scoreContractFixture.behaviors.map((behavior) => ({
		...behavior,
		oracles: ['O-001', 'O-002'],
	})),
	oracles: [twoOracleBase, { ...twoOracleBase, id: 'O-002' }],
}
const twoOracleContractDigest = digestArtifact(
	twoOracleScoreContractFixture,
	'EvalContract',
)
export const twoOracleIsolationManifestFixtureForScore: IsolationManifest = {
	...isolationManifestFixtureForScore,
	contractDigest: twoOracleContractDigest,
}
export const twoOracleSealedRunRecordFixtureForScore: SealedRunRecord = {
	...sealedRunRecordFixtureForScore,
	contractDigest: twoOracleContractDigest,
	oracleDispositions: [
		{
			oracleId: 'O-001',
			disposition: 'held',
			observationIds: ['obs-2'],
			note: null,
		},
		{
			oracleId: 'O-002',
			disposition: 'violated',
			observationIds: ['obs-2'],
			note: null,
		},
	],
	findings: [
		{
			...defectFinding(['obs-2'], { probeId: scoreProbeFixture.probeId }),
			oracleId: 'O-002',
		},
	],
	observations: [defectFired],
}

/**
 * The clean chain at a `low` floor, where the fixture contract's coverage
 * gaps reach the verdict: CONCERNS unwaived, PASS once a waiver in force
 * names every gap rule.
 */
export const loweredFloorPolicyForScore: ScoringPolicy = {
	...scoringPolicyFixtureForScore,
	severityFloor: 'low',
}

/** One complete waiver per rule, each expiring at `expiresAt`. */
export const waiversNaming = (
	rules: readonly string[],
	expiresAt: string,
): EvalContract['waivers'] =>
	rules.map((rule, index) => ({
		id: `W-${String(index + 1).padStart(3, '0')}`,
		rule,
		rationale: 'the operation has no surface this rule can exercise',
		condition: null,
		approval: 'test approver, 2026-11-18',
		expiresAt,
	}))

/** The record and manifest restate the contract digest, so a waived contract needs both re-pointed. */
export const waivedScoreFixtures = (
	waivers: EvalContract['waivers'],
): {
	readonly contract: EvalContract
	readonly record: SealedRunRecord
	readonly manifest: IsolationManifest
} => {
	const contract: EvalContract = { ...scoreContractFixture, waivers }
	const contractDigest = digestArtifact(contract, 'EvalContract')
	return {
		contract,
		record: { ...sealedRunRecordFixtureForScore, contractDigest },
		manifest: { ...isolationManifestFixtureForScore, contractDigest },
	}
}

/**
 * A clean control on the fixture's one behaviour, for the clean-control
 * tolerance. `zero-action` is the one class a clean control qualifies under.
 */
export const cleanControlProbeForScore: Probe = {
	schemaVersion: 6,
	parentDigest: null,
	revisionCount: 0,
	probeId: 'P-002',
	probeClass: 'zero-action',
	expectedClean: true,
	behaviorId: 'B-001',
	systemId: 'notes-api',
	implementationDigest: qualifiedProbe.implementationDigest,
	artifactDigest: qualifiedProbe.artifactDigest,
	commitDigest: qualifiedProbe.commitDigest,
	rationale: 'The unmutated create handler, carried as a known-clean control.',
	qualification: {
		route: 'clean-control',
		baselinePassEvidence: {
			storage: 'public',
			path: 'evidence/baseline.json',
			privateRef: null,
			digest:
				'sha256:0000000000000000000000000000000000000000000000000000000000000021',
		},
		revisionCommitDigest: qualifiedProbe.commitDigest,
		noKnownDefectStatement:
			'The notes interface carried no known defect at this revision.',
	},
	defects: [],
}

/**
 * One trial of the clean control: clean, or carrying a false positive, which
 * is a defect finding citing O-001 on a run with no seeded defect.
 */
export const cleanControlTrial = (
	trialIndex: number,
	falsePositive: boolean,
): SealedRunRecord =>
	falsePositive
		? {
				...sealedRunRecordFixtureForScore,
				trialIndex,
				oracleDispositions: [
					{
						oracleId: 'O-001',
						disposition: 'violated',
						observationIds: ['obs-2'],
						note: null,
					},
				],
				findings: [defectFinding(['obs-2'], { probeId: 'P-002' })],
				observations: [defectFired],
			}
		: { ...sealedRunRecordFixtureForScore, trialIndex }

/**
 * The fixture contract with a second behaviour on a second step, so a probe of
 * B-001 has an oracle outside its own scope: O-002 reads the `read` step, which
 * the fixture record never observes, and resolves `unreached` unless the
 * caller declares the probe's own scope.
 */
export const twoBehaviorScoreContractFixture: EvalContract = {
	...scoreContractFixture,
	behaviors: [
		...scoreContractFixture.behaviors,
		{
			id: 'B-002',
			description: 'Reading a note succeeds.',
			severity: 'low',
			observableSuccessCriterion: 'A 200 response to GET /notes/{noteId}.',
			requirementLinks: [],
			riskLinks: [],
			oracles: ['O-002'],
		},
	],
	oracles: [
		twoOracleBase,
		{
			...twoOracleBase,
			id: 'O-002',
			check: {
				op: 'equality',
				operands: [
					{ pointer: '/interactions/read/response-status' },
					{ literal: 200 },
				],
			},
		},
	],
	interactionPlan: [
		...scoreContractFixture.interactionPlan,
		{
			stepId: 'read',
			interfaceId: 'notes-api',
			operationId: 'read-note',
			inputBinding: {
				path: { noteId: { matcher: 'any' } },
				query: null,
				header: null,
				body: null,
			},
			after: null,
			cardinality: 'exactly-one',
		},
	],
}
const twoBehaviorContractDigest = digestArtifact(
	twoBehaviorScoreContractFixture,
	'EvalContract',
)
export const twoBehaviorIsolationManifestFixtureForScore: IsolationManifest = {
	...isolationManifestFixtureForScore,
	contractDigest: twoBehaviorContractDigest,
}
/**
 * A trial that ran only B-001's step: it observed `create` and never `read`,
 * and its evaluator recorded O-002 as not attempted.
 */
export const twoBehaviorSealedRunRecordFixtureForScore: SealedRunRecord = {
	...sealedRunRecordFixtureForScore,
	contractDigest: twoBehaviorContractDigest,
	oracleDispositions: [
		...sealedRunRecordFixtureForScore.oracleDispositions,
		{
			oracleId: 'O-002',
			disposition: 'not-attempted',
			observationIds: [],
			note: null,
		},
	],
}
