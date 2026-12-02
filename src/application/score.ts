/**
 * The one orchestration call chaining `ingest` -> `score` -> `emit` (AD-24),
 * awaiting `CorpusPort.resolve` (AD-34: `application/` is the only layer
 * that awaits) for two digest-verification obligations: each
 * `--private-manifest` entry, and `SealedRunRecord.isolationManifestArtifact`
 * when it names a private reference. The public branch of an
 * `ArtifactReference` has no port and no byte-read to reuse, so it stays out
 * of scope.
 *
 * Both digest comparisons are over `digestBytes(response.bytes)`, never
 * `digestArtifact`: `CorpusResolveResponse.bytes` is already the stored
 * bytes a manifest digest is declared against, and a canonical-form digest
 * over a parsed object would be the unsound comparison `deferred-work.md`
 * names as the reason this check waited for a port-awaiting caller.
 *
 * No decision logic lives here: every branch is a parse, a digest
 * comparison, an await, or a call into `ingest`/`score`/`emit` (AD-14).
 */
import { digestBytes } from '../core/canonical/digest.ts'
import { checkSchemaVersion } from '../core/compile/schema-version.ts'
import { emit } from '../core/emit/emit.ts'
import { checkPrivateArtifactManifestDigests } from '../core/emit/private-artifact-digest.ts'
import { ingest } from '../core/ingest/index.ts'
import { EvalContract } from '../core/schemas/eval-contract.ts'
import {
	EVALUATOR_CONFIGURATION_SCHEMA_VERSION,
	EvaluatorConfiguration,
} from '../core/schemas/evaluator-configuration.ts'
import type { EvidenceArtifact } from '../core/schemas/evidence-artifact.ts'
import { RuntimeFault } from '../core/schemas/faults.ts'
import {
	ISOLATION_MANIFEST_SCHEMA_VERSION,
	IsolationManifest,
} from '../core/schemas/isolation-manifest.ts'
import {
	PREFLIGHT_VERDICT_SCHEMA_VERSION,
	PreflightVerdict,
} from '../core/schemas/preflight-verdict.ts'
import { Digest } from '../core/schemas/primitives.ts'
import {
	PRIVATE_ARTIFACT_MANIFEST_SCHEMA_VERSION,
	PrivateArtifactManifest,
} from '../core/schemas/private-artifact-manifest.ts'
import { Probe } from '../core/schemas/probe.ts'
import {
	SCORING_POLICY_SCHEMA_VERSION,
	ScoringPolicy,
} from '../core/schemas/scoring-policy.ts'
import {
	SEALED_RUN_RECORD_SCHEMA_VERSION,
	SealedRunRecord,
} from '../core/schemas/sealed-run-record.ts'
import type { LadderResolution } from '../core/score/ladder.ts'
import type { QualificationResult } from '../core/score/qualification.ts'
import {
	checkDesignatedOracle,
	checkOracleScope,
	ORACLE_SCOPES,
	type OracleScopeValue,
	score,
} from '../core/score/score.ts'
import { type ClockPort, clockReadParsers } from '../ports/clock-port.ts'
import { type CorpusPort, corpusResolveParsers } from '../ports/corpus-port.ts'
import {
	checkArtifactVersion,
	checkProbeVersion,
	SCORING_POLICY_CONSEQUENCE,
} from './artifact-stamp.ts'
import { checkContractVersion } from './contract-stamp.ts'
import { displayToken } from './display-token.ts'
import { invokePort } from './invoke-port.ts'

export type RunScoreOptions = {
	/**
	 * One trial record for compatibility with the original surface, or the
	 * complete trial set. A list must contain at least one record.
	 */
	readonly record: SealedRunRecord | readonly SealedRunRecord[]
	readonly manifest: IsolationManifest | null
	readonly configuration: EvaluatorConfiguration | null
	readonly contract: EvalContract
	readonly probe: Probe
	readonly preflightVerdict: PreflightVerdict
	readonly policy: ScoringPolicy
	/** Present, its entries are checked; absent, the check is skipped: no stage row declares `private-artifact-manifest` as an input, so the command exposes it as its own optional flag. */
	readonly privateManifest: PrivateArtifactManifest | null
	/**
	 * AD-11's one scoring-version input with no artifact source anywhere in
	 * this pipeline, so it arrives caller-attested, the same posture
	 * `--run-id` already takes for a value with no JSON artifact behind it.
	 */
	readonly corpusDigest: string
	/**
	 * The oracle the probe belongs to, for a caller that knows it. Absent, the
	 * probe's behavior designates its oracle only when it lists exactly one.
	 * Present, it must be listed by the probe's behavior and declared by the
	 * contract, or `runScore` throws `DesignatedOracleRefusal` before any
	 * score work. It enters neither the scoring version nor the attested
	 * inputs: the vote it selects is retained in `trialVotes`.
	 */
	readonly designatedOracleId?: string
	/**
	 * Which oracles the probe answers to. Absent or `contract`, every oracle the
	 * contract declares. `probe`, the oracles of the behaviours the probe
	 * discharges (its own and each seeded defect's), for a caller that
	 * deliberately ran only the steps those oracles read: every other oracle is
	 * recorded in the artifact's `oracleScope` as out of scope and resolves no
	 * state, so it moves neither the verdict nor `strength.comparable`. A scope
	 * that selects no declared oracle throws `OracleScopeRefusal` before any
	 * score work.
	 */
	readonly oracleScope?: OracleScopeValue
	/**
	 * Absent when neither `privateManifest` nor a private-storage
	 * `record.isolationManifestArtifact` needs resolving: `score` then
	 * resolves no private reference.
	 */
	readonly port?: CorpusPort
	/**
	 * Read once per call for the scoring instant a contract waiver's
	 * `expiresAt` is tested against. Required: `core/` reads no clock (AD-1),
	 * and a defaulted instant would let an expired waiver keep excusing its
	 * gap.
	 */
	readonly clock: ClockPort
	readonly signal: AbortSignal
}

/**
 * A `designatedOracleId` the probe's behavior or the contract does not
 * support. A caller-input refusal: the CLI maps it to its usage exit, and no
 * score work or artifact follows it.
 */
export class DesignatedOracleRefusal extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'DesignatedOracleRefusal'
	}
}

/**
 * An `oracleScope` that is not one of `ORACLE_SCOPES`, or a `probe` scope
 * whose behaviours list no oracle the contract declares. A caller-input
 * refusal, like `DesignatedOracleRefusal`: the CLI maps it to its usage exit,
 * and no score work or artifact follows it.
 */
export class OracleScopeRefusal extends Error {
	constructor(message: string) {
		super(message)
		this.name = 'OracleScopeRefusal'
	}
}

export type RunScoreResult = {
	/**
	 * `null` only on the Invalid rung: `emit`'s own module comment says
	 * reaching that rung "is the caller's own signal to stop before minting
	 * an artifact at all", mirroring `worked-example-target.ts`'s own
	 * `if (ladder.verdict === null) fail(...)` guard before its `emit` call.
	 * No legal `EvidenceArtifact` carries a `null` verdict, so this is the
	 * one case with nothing to return here.
	 */
	readonly artifact: EvidenceArtifact | null
	readonly ladder: LadderResolution
	/**
	 * AD-9's gate over `options.probe`, carried out of `score` unchanged. A
	 * rejected probe resolves an oracle to `infrastructure-error` wherever no
	 * higher-precedence AD-33 row already resolved it, and any of those states
	 * lands the run on the Invalid rung, where `artifact` is `null` and there
	 * is no artifact field for the reason to travel in. A contract declaring no
	 * oracles resolves no outcome at all: that run mints an artifact carrying
	 * no trace of the rejection. `failures` is the reason in both cases, in the
	 * closed `QualificationFailureCode` vocabulary.
	 */
	readonly qualification: QualificationResult
}

function parseFault(artifactPath: string, cause: unknown): RuntimeFault {
	return new RuntimeFault(
		'schema-parse-failure',
		artifactPath,
		`input does not conform to the ${artifactPath} schema`,
		{ cause },
	)
}

/**
 * AD-11's version equality for the sealed run record, first and before the
 * strict parse. A record stamped for another version rarely parses under this
 * one's shape, and `schema-parse-failure` names none of that: the stamp is read
 * off the raw value so the fault says which version this build reads. A value
 * with no numeric stamp is left to the parse, which names the missing field.
 */
function checkRecordVersions(input: readonly unknown[]): void {
	for (const [index, candidate] of input.entries()) {
		const raw = candidate as {
			schemaVersion?: unknown
			trialIndex?: unknown
		} | null
		const stamped = raw?.schemaVersion
		if (typeof stamped !== 'number') continue
		const trialIndex = raw?.trialIndex
		checkSchemaVersion({
			stamped,
			accepted: SEALED_RUN_RECORD_SCHEMA_VERSION,
			artifactPath: `SealedRunRecord[${
				typeof trialIndex === 'number'
					? `trialIndex=${trialIndex}`
					: `index=${index}`
			}].schemaVersion`,
			consequence:
				'a record written for another version would be scored under a shape this build does not define',
		})
	}
}

function parseRecord(input: SealedRunRecord): SealedRunRecord {
	checkRecordVersions([input])
	const parsed = SealedRunRecord.safeParse(input)
	if (!parsed.success) throw parseFault('SealedRunRecord', parsed.error)
	return parsed.data
}

function parseRecords(
	input: SealedRunRecord | readonly SealedRunRecord[],
): readonly [SealedRunRecord, ...SealedRunRecord[]] {
	if (!Array.isArray(input)) return [parseRecord(input as SealedRunRecord)]
	checkRecordVersions(input)
	const parsed = SealedRunRecord.array().min(1).safeParse(input)
	if (!parsed.success) throw parseFault('SealedRunRecord[]', parsed.error)
	const sorted = [...parsed.data].sort(
		(left, right) => left.trialIndex - right.trialIndex,
	)
	// Zod's `.min(1)` proves the tuple head that its array inference omits.
	return sorted as [SealedRunRecord, ...SealedRunRecord[]]
}

function parseManifest(
	input: IsolationManifest | null,
): IsolationManifest | null {
	if (input === null) return null
	checkArtifactVersion(input, {
		accepted: ISOLATION_MANIFEST_SCHEMA_VERSION,
		artifactPath: 'IsolationManifest.schemaVersion',
		consequence:
			'a manifest written for another version would be checked for isolation violations under a shape this build does not define',
	})
	const parsed = IsolationManifest.safeParse(input)
	if (!parsed.success) throw parseFault('IsolationManifest', parsed.error)
	return parsed.data
}

function parseConfiguration(
	input: EvaluatorConfiguration | null,
): EvaluatorConfiguration | null {
	if (input === null) return null
	checkArtifactVersion(input, {
		accepted: EVALUATOR_CONFIGURATION_SCHEMA_VERSION,
		artifactPath: 'EvaluatorConfiguration.schemaVersion',
		consequence:
			'a configuration written for another version would be ingested under a shape this build does not define',
	})
	const parsed = EvaluatorConfiguration.safeParse(input)
	if (!parsed.success) throw parseFault('EvaluatorConfiguration', parsed.error)
	return parsed.data
}

function parseContract(input: EvalContract): EvalContract {
	checkContractVersion(input)
	const parsed = EvalContract.safeParse(input)
	if (!parsed.success) throw parseFault('EvalContract', parsed.error)
	return parsed.data
}

function parseProbe(input: Probe): Probe {
	checkProbeVersion(input)
	const parsed = Probe.safeParse(input)
	if (!parsed.success) throw parseFault('Probe', parsed.error)
	return parsed.data
}

function parsePreflightVerdict(input: PreflightVerdict): PreflightVerdict {
	checkArtifactVersion(input, {
		accepted: PREFLIGHT_VERDICT_SCHEMA_VERSION,
		artifactPath: 'PreflightVerdict.schemaVersion',
		consequence:
			'a verdict written for another version would gate the run under a shape this build does not define',
	})
	const parsed = PreflightVerdict.safeParse(input)
	if (!parsed.success) throw parseFault('PreflightVerdict', parsed.error)
	return parsed.data
}

function parsePolicy(input: ScoringPolicy): ScoringPolicy {
	checkArtifactVersion(input, {
		accepted: SCORING_POLICY_SCHEMA_VERSION,
		artifactPath: 'ScoringPolicy.schemaVersion',
		consequence: SCORING_POLICY_CONSEQUENCE,
	})
	const parsed = ScoringPolicy.safeParse(input)
	if (!parsed.success) throw parseFault('ScoringPolicy', parsed.error)
	return parsed.data
}

function parsePrivateManifest(
	input: PrivateArtifactManifest | null,
): PrivateArtifactManifest | null {
	if (input === null) return null
	checkArtifactVersion(input, {
		accepted: PRIVATE_ARTIFACT_MANIFEST_SCHEMA_VERSION,
		artifactPath: 'PrivateArtifactManifest.schemaVersion',
		consequence:
			'a manifest written for another version would be checked against the corpus under a shape this build does not define',
	})
	const parsed = PrivateArtifactManifest.safeParse(input)
	if (!parsed.success) throw parseFault('PrivateArtifactManifest', parsed.error)
	return parsed.data
}

function parseCorpusDigest(input: string): string {
	const parsed = Digest.safeParse(input)
	if (!parsed.success) {
		throw parseFault('ScoringVersionInputs.corpusDigest', parsed.error)
	}
	return parsed.data
}

/**
 * The port a private reference needs resolving through but was not given.
 * Unreachable from the CLI, which refuses the same shape as a usage error
 * before `runScore` is ever called; a bypass-only precondition violation, so
 * a plain `TypeError` per `emit.ts`'s own "reachable only through a
 * type-system bypass" precedent, never a `RuntimeFault` for a shape no
 * legitimate caller can reach.
 */
function requirePort(
	port: CorpusPort | undefined,
	artifactPath: string,
): CorpusPort {
	if (port === undefined) {
		throw new TypeError(
			`runScore(): ${artifactPath} names a private reference, but no CorpusPort was supplied`,
		)
	}
	return port
}

/** Resolves one private reference and digests its stored bytes -- never `digestArtifact`; see this module's header. */
async function resolvedDigestOf(
	privateRef: string,
	port: CorpusPort,
	signal: AbortSignal,
): Promise<string> {
	const response = await invokePort({
		request: { privateRef },
		requestParser: corpusResolveParsers.request,
		responseParser: corpusResolveParsers.response,
		port: port.resolve,
		signal,
		requestPath: 'CorpusResolveRequest',
		responsePath: 'CorpusResolveResponse',
	})
	return digestBytes(response.bytes)
}

/** Each `--private-manifest` entry's declared digest, checked against its resolved bytes. */
async function checkPrivateManifestEntries(
	manifest: PrivateArtifactManifest,
	port: CorpusPort | undefined,
	signal: AbortSignal,
): Promise<void> {
	// `PrivateArtifactManifest.entries` carries no `.min(1)`, so an empty
	// manifest is legal input with nothing to resolve. Checked before
	// `requirePort`: a manifest with zero entries needs no port at all, and
	// demanding one anyway would make an empty `--private-manifest` require
	// `--corpus-root` for no reason.
	if (manifest.entries.length === 0) return
	const resolvedPort = requirePort(port, 'PrivateArtifactManifest')
	const resolvedDigests = new Map<string, string>()
	// Sequential, matching `runPreflight`'s own precedent: no ordering
	// constraint applies here, but one seam awaiting a port is enough seams.
	for (const entry of manifest.entries) {
		resolvedDigests.set(
			entry.privateRef,
			await resolvedDigestOf(entry.privateRef, resolvedPort, signal),
		)
	}
	checkPrivateArtifactManifestDigests(manifest, resolvedDigests)
}

/** `isolationManifestArtifact`'s declared digest, checked against its resolved bytes, private storage only. */
async function checkIsolationManifestArtifact(
	record: SealedRunRecord,
	port: CorpusPort | undefined,
	signal: AbortSignal,
	artifactPath = 'SealedRunRecord.isolationManifestArtifact',
): Promise<void> {
	const reference = record.isolationManifestArtifact
	if (reference.storage !== 'private') return
	const resolvedPort = requirePort(port, artifactPath)
	const resolved = await resolvedDigestOf(
		reference.privateRef,
		resolvedPort,
		signal,
	)
	if (resolved !== reference.digest) {
		throw new RuntimeFault(
			'digest-mismatch',
			artifactPath,
			`declares digest "${reference.digest}", but the resolved bytes digest to "${resolved}"`,
		)
	}
}

export async function runScore(
	options: RunScoreOptions,
): Promise<RunScoreResult> {
	const records = parseRecords(options.record)
	const manifest = parseManifest(options.manifest)
	const configuration = parseConfiguration(options.configuration)
	const contract = parseContract(options.contract)
	const probe = parseProbe(options.probe)
	const preflightVerdict = parsePreflightVerdict(options.preflightVerdict)
	const policy = parsePolicy(options.policy)
	const privateManifest = parsePrivateManifest(options.privateManifest)
	const corpusDigest = parseCorpusDigest(options.corpusDigest)
	const { designatedOracleId, oracleScope, port, clock, signal } = options

	if (designatedOracleId !== undefined) {
		const refusal = checkDesignatedOracle(contract, probe, designatedOracleId)
		if (refusal !== null) throw new DesignatedOracleRefusal(refusal)
	}
	if (
		oracleScope !== undefined &&
		!(ORACLE_SCOPES as readonly string[]).includes(oracleScope)
	) {
		throw new OracleScopeRefusal(
			`--oracle-scope "${displayToken(String(oracleScope))}" is not one of ${ORACLE_SCOPES.join(', ')}`,
		)
	}
	if (oracleScope === 'probe') {
		const refusal = checkOracleScope(contract, probe)
		if (refusal !== null) throw new OracleScopeRefusal(refusal)
	}

	if (privateManifest !== null) {
		await checkPrivateManifestEntries(privateManifest, port, signal)
	}
	for (const record of records) {
		await checkIsolationManifestArtifact(
			record,
			port,
			signal,
			records.length === 1
				? undefined
				: `SealedRunRecord[trialIndex=${record.trialIndex}].isolationManifestArtifact`,
		)
	}

	const validated = records.map((record) =>
		ingest(record, manifest, configuration),
	)
	const { now: scoredAt } = await invokePort({
		request: {},
		requestParser: clockReadParsers.request,
		responseParser: clockReadParsers.response,
		port: clock.read,
		signal,
		requestPath: 'ClockReadRequest',
		responsePath: 'ClockReadResponse',
	})
	const scored = score(
		contract,
		validated,
		probe,
		preflightVerdict,
		policy,
		// Neither has a declared-input source: no oracle-level waiver state is
		// declared anywhere (contract waivers name AD-20 rules and apply to
		// coverage gaps through `scoredAt` below), and the run record carries
		// no AD-26 evaluation fault field, mirroring `worked-example-target.ts`'s
		// own precedent for the identical gap.
		'none',
		false,
		scoredAt,
		designatedOracleId,
		oracleScope,
	)

	if (scored.ladder.verdict === null) {
		return {
			artifact: null,
			ladder: scored.ladder,
			qualification: scored.probeQualification,
		}
	}

	const artifact = emit(
		scored,
		corpusDigest,
		// AD-11 names the same fixture digest `PreflightVerdict.fixtureDigest`
		// already carries: restated, never re-derived.
		preflightVerdict.fixtureDigest,
		records[0].evaluatorConfigurationDigest,
	)
	return {
		artifact,
		ladder: scored.ladder,
		qualification: scored.probeQualification,
	}
}
