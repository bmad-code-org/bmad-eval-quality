// emit.ts's own orchestration: one case per I/O Matrix row (row 7, the
// private-artifact digest comparator, is covered by the sibling
// `private-artifact-digest.test.ts` -- it names a different module), plus a
// production-mode and a contract-scoring-mode shape check. Built on
// `tests/schemas/fixtures/artifact-fixtures.ts`'s `digestOf` and
// `tests/score/fixtures/probe-witness.ts`'s `qualifiedProbe`, plus a
// hand-built `ScoredOutcomesAndVerdict` fixture: `emit.ts`'s own declared
// input, so there is no upstream `score()` call to route through.

import { describe, expect, it } from 'vitest'
import { digestArtifact } from '../../src/core/canonical/digest.ts'
import { emit } from '../../src/core/emit/emit.ts'
import type { EvalContract } from '../../src/core/schemas/eval-contract.ts'
import {
	type CoverageGap,
	EvidenceArtifact,
	type TrialOutcome,
	type UncitedFindingGap,
} from '../../src/core/schemas/evidence-artifact.ts'
import type { ScoringPolicy } from '../../src/core/schemas/scoring-policy.ts'
import type {
	ContractAssessment,
	EvidenceIntegrityInputs,
	LadderResolution,
	OutcomeStateInputs,
	ProductionAssessment,
	ScoredOutcome,
} from '../../src/core/score/ladder.ts'
import type {
	QualificationResult,
	QualifiedProbe,
	SealedProbeSet,
} from '../../src/core/score/qualification.ts'
import type { TrialSetResult } from '../../src/core/score/reduce-trials.ts'
import type { ScoredOutcomesAndVerdict } from '../../src/core/score/score.ts'
import type { SignedProbe } from '../../src/core/score/witness.ts'
import { digestOf } from '../schemas/fixtures/artifact-fixtures.ts'
import { qualifiedProbe } from '../score/fixtures/probe-witness.ts'

// A distinct identifier from the shared fixture's, so the two never collide
// in a suite that carries both. `qualifiedProbe`'s own is schema-valid
// `ProbeId` shape now, so this is a naming choice rather than a workaround.
const probe: SignedProbe = { ...qualifiedProbe, probeId: 'P-001' }

const minimalContract: EvalContract = {
	schemaVersion: 7,
	parentDigest: null,
	revisionCount: 0,
	contractId: 'emit-stage-contract',
	sourceSpecDigest: null,
	behaviors: [
		{
			id: 'B-001',
			description: 'A behaviour.',
			severity: 'material',
			observableSuccessCriterion: null,
			requirementLinks: [],
			riskLinks: [],
			oracles: [],
		},
	],
	oracles: [],
	rubrics: [],
	waivers: [],
	permittedInterfaces: [],
	referenceSets: null,
	siblingGroups: null,
	interactionPlan: [],
	scopedResources: null,
	forbiddenInputs: [],
	testData: { setup: null, cleanup: null, principals: null, resources: null },
	budgets: { maxToolCalls: 0, maxWallClockMinutes: 0, maxCostUsd: '0' },
	safetyLimits: [],
	requiredEvidence: [],
	probeStepBound: null,
	fixtureReset: null,
}

const policy: ScoringPolicy = {
	schemaVersion: 2,
	parentDigest: null,
	revisionCount: 0,
	policyId: 'emit-stage-policy',
	severityFloor: 'material',
	confidenceThreshold: 0.5,
	catchThreshold: 0.5,
	minimumTrialCount: 3,
	reExecutionCap: 2,
	remediationCap: 3,
	regexMatchStepBudget: 1_000_000,
}

const qualifiedProbeEntry: QualifiedProbe = {
	probe,
	result: { qualified: true, failures: [], declarationChecksRan: true },
}

const rejectedProbeEntry: QualifiedProbe = {
	probe,
	result: {
		qualified: false,
		failures: [
			{
				code: 'signature-absent',
				artifactPath: `Probe[probeId=${probe.probeId}].defectSignature`,
				detail: 'no signature declared',
			},
		],
		declarationChecksRan: true,
	},
}

const sealedProbesQualified: SealedProbeSet = {
	admitted: [qualifiedProbeEntry],
	rejected: [],
}

const sealedProbesRejected: SealedProbeSet = {
	admitted: [],
	rejected: [rejectedProbeEntry],
}

/**
 * The one entry's own result, so a case overriding `sealedProbes` cannot hand
 * `emit` a set that rejected the probe next to a `probeQualification` saying it
 * qualified. `score` cannot produce that pair, and `emit` reads the field
 * nowhere today, so nothing would catch it.
 */
const qualificationOf = (sealed: SealedProbeSet): QualificationResult => {
	const entry = sealed.admitted[0] ?? sealed.rejected[0]
	if (entry === undefined) {
		throw new Error('this fixture seals exactly one probe')
	}
	return entry.result
}

const cleanTrialSetResult: TrialSetResult = {
	exercised: true,
	caught: true,
	validCount: 3,
	caughtCount: 2,
	invalidatedAttempts: [],
}

const baseOutcome: TrialOutcome = {
	oracleId: 'O-001',
	trialIndex: 1,
	probeId: probe.probeId,
	state: 'caught',
	severity: 'critical',
	disposition: 'violated',
	resolvedFrom: 'F-001',
	corroboration: 'agrees',
	selectedObservationIds: ['obs-1'],
	checkResolution: null,
}

const cleanTrialOutcomes: readonly TrialOutcome[] = [
	baseOutcome,
	{ ...baseOutcome, trialIndex: 2 },
	{ ...baseOutcome, trialIndex: 3, state: 'missed' },
]

const scoredOutcome: ScoredOutcome = {
	oracleId: 'O-001',
	required: true,
	severity: 'critical',
	checkResolved: true,
	resolution: {
		rule: 'oracle-cited-defect',
		waiverRule: null,
		corroborationRule: 'check-confirms-finding',
		state: 'caught',
		corroboration: 'agrees',
		resolvedFrom: 'F-001',
		selectedObservationIds: ['obs-1'],
		declinedFindingIds: [],
		invalidatingConditions: [],
	},
}

const cleanEvidenceIntegrity: EvidenceIntegrityInputs = {
	disclosure: { truncationBound: null, reportedIncomplete: false },
	overTruncated: false,
	unavailable: false,
	internallyInconsistent: false,
	isolationViolation: [],
	duplicateRecordIdentifiers: [],
	danglingCitations: [],
	danglingDispositionCitations: [],
	forbiddenInputsNotWithheld: [],
	crossArtifactDisagreements: [],
	evaluatorConfigurationAbsent: [],
	evaluatorConfigurationDigestMismatches: [],
	judgeResultsUnscored: [],
	trialSetDisagreements: [],
}

const cleanOutcomeState = (
	overrides: Partial<OutcomeStateInputs> = {},
): OutcomeStateInputs => ({
	outcomes: [scoredOutcome],
	unwitnessedQuotations: [],
	trials: {
		declaredMinimum: 3,
		completed: 3,
		completedAttempts: [1, 2, 3],
		invalidatedAttempts: [],
	},
	reExecutionCap: 2,
	...overrides,
})

const productionAssessment = (
	overrides: Partial<ProductionAssessment> = {},
): ProductionAssessment => ({
	mode: 'production',
	outcomeState: cleanOutcomeState(),
	evidenceIntegrity: cleanEvidenceIntegrity,
	evaluatorRecommendation: 'PASS',
	coverageGaps: [],
	uncitedDefectFindings: [],
	findings: [],
	confidenceThreshold: 0.5,
	remediationState: {
		lengthConsistent: true,
		noRepeatedDigest: true,
		noGap: true,
	},
	preflightPassed: true,
	severityFloor: 'material',
	cleanControl: null,
	...overrides,
})

const contractAssessment = (
	overrides: Partial<ContractAssessment> = {},
): ContractAssessment => ({
	mode: 'contract-scoring',
	outcomeState: cleanOutcomeState(),
	evidenceIntegrity: cleanEvidenceIntegrity,
	evaluatorRecommendation: 'PASS',
	coverageGaps: [],
	uncitedDefectFindings: [],
	findings: [],
	confidenceThreshold: 0.5,
	remediationState: {
		lengthConsistent: true,
		noRepeatedDigest: true,
		noGap: true,
	},
	preflightPassed: true,
	severityFloor: 'material',
	cleanControl: null,
	systemRecommendationRecorded: 'PASS',
	systemRecommendationNote: null,
	...overrides,
})

const passLadder: LadderResolution = {
	verdict: 'PASS',
	exitCode: 0,
	strictPromotable: true,
	basis: [],
}

const scoredOf = (
	overrides: Partial<ScoredOutcomesAndVerdict> = {},
): ScoredOutcomesAndVerdict => {
	const sealedProbes = overrides.sealedProbes ?? sealedProbesQualified
	return {
		assessment: contractAssessment(),
		ladder: passLadder,
		runId: 'run-1',
		contract: minimalContract,
		policy,
		probe,
		sealedProbes,
		probeQualification: qualificationOf(sealedProbes),
		trialSetResult: cleanTrialSetResult,
		outcomes: cleanTrialOutcomes,
		reducedProbeOutcomes: [
			{
				probeId: probe.probeId,
				severity: 'critical',
				exercised: cleanTrialSetResult.exercised,
				caught: cleanTrialSetResult.caught,
				catchThreshold: policy.catchThreshold,
				trialVotes: [
					{ trialIndex: 1, state: 'caught' },
					{ trialIndex: 2, state: 'caught' },
					{ trialIndex: 3, state: 'missed' },
				],
				validCount: cleanTrialSetResult.validCount,
				caughtCount: cleanTrialSetResult.caughtCount,
				invalidatedAttempts: [...cleanTrialSetResult.invalidatedAttempts],
			},
		],
		uncitedFindings: [],
		oracleScope: null,
		...overrides,
	}
}

const emitOf = (overrides: Partial<ScoredOutcomesAndVerdict> = {}) =>
	emit(scoredOf(overrides), digestOf(200), digestOf(201), digestOf(202))

describe('emit: the I/O & Edge-Case Matrix', () => {
	it('Matrix row 1: a clean production run parses, mode production, productionVerdict set, no contractVerdict key', () => {
		const result = emitOf({ assessment: productionAssessment() })
		const parsed = EvidenceArtifact.parse(result)
		expect(parsed.mode).toBe('production')
		expect(result).not.toHaveProperty('contractVerdict')
		if (parsed.mode === 'production') {
			expect(parsed.productionVerdict).toBe('PASS')
		}
	})

	it('Matrix row 2: an uncited defect finding carries into uncitedFindingGaps, systemRecommendationRecorded/Note set from the assessment', () => {
		const uncitedGap: UncitedFindingGap = {
			findingId: 'F-999',
			observationIds: ['obs-1'],
			quotedEvidence: [
				{ quote: 'evidence', channel: 'response-status', artifactId: null },
			],
			severity: 'material',
		}
		const result = emitOf({
			assessment: contractAssessment({
				uncitedDefectFindings: [uncitedGap],
				systemRecommendationRecorded: 'CONCERNS',
				systemRecommendationNote: 'a note',
			}),
		})
		expect(result.mode).toBe('contract-scoring')
		if (result.mode === 'contract-scoring') {
			expect(result.uncitedFindingGaps).toEqual([uncitedGap])
			expect(result.systemRecommendationRecorded).toBe('CONCERNS')
			expect(result.systemRecommendationNote).toBe('a note')
		}
	})

	it('Matrix row 3: excludedProbeIds is empty when the scored probe itself qualified', () => {
		const result = emitOf({ sealedProbes: sealedProbesQualified })
		expect(result.excludedProbeIds).toEqual([])
	})

	it('Matrix row 3: excludedProbeIds carries one entry when the scored probe did not qualify', () => {
		const result = emitOf({ sealedProbes: sealedProbesRejected })
		expect(result.excludedProbeIds).toEqual([probe.probeId])
	})

	it('Matrix row 3: comparabilityKey and strength.vector are still computed over zero admitted probes', () => {
		const result = emitOf({ sealedProbes: sealedProbesRejected })
		expect(result.comparabilityKey).toBe(
			digestArtifact(
				{
					scoringPolicyDigest: digestArtifact(policy, 'ScoringPolicy'),
					probeIds: [],
				},
				'ComparabilityKey',
			),
		)
		expect(result.strength.vector).toEqual({
			defect: null,
			gameability: null,
			'zero-action': null,
		})
	})

	it('carries non-empty uncitedFindings and coverageGaps through unchanged', () => {
		const coverageGap: CoverageGap = {
			rule: 'a-coverage-rule',
			relevancePredicate: 'applies',
			satisfactionPredicate: 'satisfied',
			satisfied: false,
			severity: 'material',
			waiverId: null,
		}
		const result = emitOf({
			uncitedFindings: ['F-777'],
			assessment: contractAssessment({ coverageGaps: [coverageGap] }),
		})
		expect(result.uncitedFindings).toEqual(['F-777'])
		expect(result.coverageGaps).toEqual([coverageGap])
	})

	it("Matrix row 4: an outcome carrying disposition 'not-attempted' (score.ts's ambiguity-guard default) passes through unchanged", () => {
		const notAttemptedOutcome: TrialOutcome = {
			...baseOutcome,
			disposition: 'not-attempted',
		}
		const outcomes = [notAttemptedOutcome, ...cleanTrialOutcomes.slice(1)]
		const result = emitOf({ outcomes })
		expect(result.outcomes).toEqual(outcomes)
	})

	it('Matrix row 5: an unreached outcome marks strength.comparable false, the vector still reported', () => {
		const unreached: ScoredOutcome = {
			...scoredOutcome,
			resolution: {
				...scoredOutcome.resolution,
				rule: 'steps-unreached',
				state: 'unreached',
			},
		}
		const result = emitOf({
			assessment: contractAssessment({
				outcomeState: cleanOutcomeState({ outcomes: [unreached] }),
			}),
		})
		expect(result.strength.comparable).toBe(false)
		expect(result.strength.vector.defect).not.toBeNull()
	})

	it('Matrix row 6: completed trials below the declared minimum marks strength.comparable false', () => {
		const result = emitOf({
			outcomes: [baseOutcome],
			trialSetResult: {
				exercised: true,
				caught: true,
				validCount: 1,
				caughtCount: 1,
				invalidatedAttempts: [],
			},
			reducedProbeOutcomes: [
				{
					probeId: probe.probeId,
					severity: 'critical',
					exercised: true,
					caught: true,
					catchThreshold: policy.catchThreshold,
					trialVotes: [{ trialIndex: 1, state: 'caught' }],
					validCount: 1,
					caughtCount: 1,
					invalidatedAttempts: [],
				},
			],
			assessment: contractAssessment({
				outcomeState: cleanOutcomeState({
					trials: {
						declaredMinimum: 3,
						completed: 1,
						completedAttempts: [1],
						invalidatedAttempts: [],
					},
				}),
			}),
		})
		expect(result.strength.comparable).toBe(false)
	})

	// Row 7 (a PrivateArtifactManifest entry digest disagreeing with its
	// resolved bytes) names `private-artifact-digest.ts`, a different module
	// with no caller in this story; its match/mismatch cases live in
	// `tests/emit/private-artifact-digest.test.ts`.

	it('Matrix row 8: assessment.mode read inconsistently between the branch decision and the mode-agreement check throws TypeError (a type-system bypass only)', () => {
		const real = productionAssessment()
		let reads = 0
		// The first read decides which branch `emit` builds and stamps
		// `artifact.mode`; the second is the one inside its own mode-agreement
		// check. No legitimately-typed caller can make the two disagree, since
		// `artifact.mode` is a literal stamped from the first read alone -- this
		// Proxy is the only way to reach the throw.
		const lyingAssessment = new Proxy(real, {
			get: (target, key, receiver) => {
				if (key === 'mode') {
					reads += 1
					return reads === 1 ? 'production' : 'contract-scoring'
				}
				return Reflect.get(target, key, receiver)
			},
		})
		expect(() => emitOf({ assessment: lyingAssessment })).toThrow(TypeError)
	})

	// `scored.ladder.verdict` is legitimately typed `Verdict | null` (AD-21's
	// Invalid rung); `emit.ts` trusts the caller's own precondition rather
	// than re-throwing on it (Decision 12), but the assembled artifact is
	// schema-validated before it freezes, so a `null` verdict that reaches
	// this point despite that precondition fails loudly instead of shipping
	// a schema-invalid `EvidenceArtifact`.
	it('a null ladder verdict fails EvidenceArtifact validation rather than minting an invalid artifact', () => {
		expect(() => emitOf({ ladder: { ...passLadder, verdict: null } })).toThrow(
			/EvidenceArtifact validation/,
		)
	})

	// `dotPath`'s array-index-bracketed, then object-key-dotted case, mirroring
	// `tests/seal/seal.test.ts`'s own "names a nested failing field" test for
	// the identical formatter, duplicated here rather than shared.
	it('names a nested failing field with the array index bracketed and the object key dotted', () => {
		const invalidOutcome = {
			...baseOutcome,
			oracleId: 'not-an-id',
		} as TrialOutcome
		expect(() => emitOf({ outcomes: [invalidOutcome] })).toThrow(
			/first at "outcomes\[0\]\.oracleId"/,
		)
	})

	it('refuses a reduction whose caught decision contradicts its counts and threshold', () => {
		const scored = scoredOf()
		const inconsistent = {
			...scored,
			reducedProbeOutcomes: scored.reducedProbeOutcomes.map((outcome) => ({
				...outcome,
				caught: false,
			})),
		}

		expect(() =>
			emit(inconsistent, digestOf(200), digestOf(201), digestOf(202)),
		).toThrow(
			/trial reduction is inconsistent.*reducedProbeOutcomes\[0\]\.caught/,
		)
	})

	it('refuses a reduced caught count unsupported by detailed trial outcomes', () => {
		const scored = scoredOf()
		const inconsistent = {
			...scored,
			outcomes: scored.outcomes.map((outcome) => ({
				...outcome,
				state: 'missed' as const,
			})),
		}

		expect(() =>
			emit(inconsistent, digestOf(200), digestOf(201), digestOf(202)),
		).toThrow(/trial reduction is inconsistent.*trialVotes\[0\]/)
	})
})

describe('emit: production-mode and contract-scoring-mode shape', () => {
	it('mints a fully-shaped, schema-valid production EvidenceArtifact', () => {
		const scored = scoredOf({ assessment: productionAssessment() })
		const result = emit(scored, digestOf(200), digestOf(201), digestOf(202))
		const parsed = EvidenceArtifact.parse(result)
		expect(parsed.schemaVersion).toBe(5)
		expect(parsed.parentDigest).toBeNull()
		expect(parsed.revisionCount).toBe(0)
		expect(parsed.runId).toBe(scored.runId)
		expect(parsed.mode).toBe('production')
		// `mode` is the one member that is not a choice, and the constraint
		// ledger's `evidence-mode-caller-attested` entry names this stage as
		// where that is enforced, since no JSON Schema keyword can carry it
		// without a Zod/ajv disagreement the differential exists to catch.
		expect(parsed.callerAttestedInputs).toEqual([
			'corpusDigest',
			'fixtureDigest',
			'evaluatorConfigurationDigest',
			'mode',
		])
		expect(parsed.callerAttestedInputs).toContain('mode')
		expect(parsed.scoringVersionInputs).toEqual({
			contractSchemaVersion: minimalContract.schemaVersion,
			corpusDigest: digestOf(200),
			fixtureDigest: digestOf(201),
			evaluatorConfigurationDigest: digestOf(202),
			scoringPolicyDigest: digestArtifact(policy, 'ScoringPolicy'),
			mode: 'production',
		})
		if (parsed.mode === 'production') {
			expect(parsed.productionVerdict).toBe('PASS')
		}
		// AD-29: `emit` freezes what it owns, matching `seal()`/`preflight`'s
		// own precedent for the other two minting stages.
		expect(Object.isFrozen(result)).toBe(true)
		expect(Object.isFrozen(result.strength)).toBe(true)
		expect(Object.isFrozen(result.outcomes)).toBe(true)
		// `commonFields`, shared by both mode branches, so checked once here
		// rather than duplicated in the contract-scoring case below.
		expect(parsed.strength.basis).toBe('measured')
		expect(parsed.remediation).toEqual({
			revisionCount: minimalContract.revisionCount,
			cap: policy.remediationCap,
			capSource: 'caller-attested',
			lineageChain: scored.assessment.remediationState,
		})
	})

	it('mints a fully-shaped, schema-valid contract-scoring EvidenceArtifact', () => {
		const scored = scoredOf({ assessment: contractAssessment() })
		const result = emit(scored, digestOf(200), digestOf(201), digestOf(202))
		const parsed = EvidenceArtifact.parse(result)
		expect(parsed.mode).toBe('contract-scoring')
		expect(parsed.comparabilityKey).toBe(
			digestArtifact(
				{
					scoringPolicyDigest: digestArtifact(policy, 'ScoringPolicy'),
					probeIds: [probe.probeId],
				},
				'ComparabilityKey',
			),
		)
		if (parsed.mode === 'contract-scoring') {
			expect(parsed.contractVerdict).toBe('PASS')
			expect(parsed.uncitedFindingGaps).toEqual([])
			expect(parsed.systemRecommendationRecorded).toBe('PASS')
			expect(parsed.systemRecommendationNote).toBeNull()
		}
	})
})

describe('emit: STAGE_SIGNATURES conformance', () => {
	it('the one declared input stays byte-identical, module names the new file, and evidence-artifact stays owned by emit', async () => {
		const { ARTIFACT_PRODUCERS, STAGE_SIGNATURES } = await import(
			'../../src/core/lineage/stage-table.ts'
		)
		expect(STAGE_SIGNATURES.emit.module).toBe('src/core/emit/emit.ts')
		expect(STAGE_SIGNATURES.emit.inputs).toEqual([
			'scored-outcomes-and-verdict',
		])
		expect(STAGE_SIGNATURES.emit.valueInputs).toEqual([
			'corpusDigest',
			'fixtureDigest',
			'evaluatorConfigurationDigest',
		])
		expect(ARTIFACT_PRODUCERS['evidence-artifact']).toBe('emit')
	})
})

describe('the caller-attested list always names mode', () => {
	// The enforcement point the constraint ledger's `evidence-mode-caller-attested`
	// entry names. `ScoringVersionInputs.mode` is read from the sealed run
	// record and never re-derived, so an artifact omitting it from this list is
	// a misdeclaration under AD-32 rather than a stricter integration, and the
	// schema admits that shape on purpose.
	it.each([
		['production', () => scoredOf({ assessment: productionAssessment() })],
		['contract-scoring', () => scoredOf({ assessment: contractAssessment() })],
	] as const)('in %s mode', (_label, build) => {
		const parsed = EvidenceArtifact.parse(
			emit(build(), digestOf(200), digestOf(201), digestOf(202)),
		)
		expect(parsed.callerAttestedInputs).toContain('mode')
	})
})
