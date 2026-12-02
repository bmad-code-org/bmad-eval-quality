/**
 * `run` (Story 6.5, AC 11): the three commands, each one orchestration call
 * plus serialization. Every effect is a member of `RunEnvironment`, so the
 * whole file runs in memory: no stream, no filesystem, no `process`.
 *
 * The environment below is the only fake. `resolvePath` is a hand-written
 * normaliser: `src/cli/run.ts` may not import `node:path`, and a test that
 * imported it would resolve against this process's working directory.
 */

import { describe, expect, it, vi } from 'vitest'
import {
	compile,
	type PreflightFromObservationsOptions,
	preflightFromObservations,
	RuntimeFault,
	StructuralFailure,
	seal,
	serializeArtifact,
} from '../../src/application/index.ts'
import type { ParsedInvocation } from '../../src/cli/arguments.ts'
import { COMMANDS, parseArguments } from '../../src/cli/arguments.ts'
import {
	type CommandOutcome,
	EXIT_CONCERNS_PROMOTED,
	EXIT_FAIL,
	EXIT_FAULT,
	EXIT_INVALID,
	EXIT_OK,
	EXIT_STRUCTURAL_FAILURE,
	EXIT_USAGE,
	exitCodeFor,
} from '../../src/cli/exit-codes.ts'
import { EXIT_CODE_TABLE } from '../../src/cli/render.ts'
import {
	APPLICATION,
	type ApplicationFacade,
	type RunEnvironment,
	run,
} from '../../src/cli/run.ts'
import { planPreflight } from '../../src/core/preflight/plan.ts'
import { EVAL_CONTRACT_SCHEMA_VERSION } from '../../src/core/schemas/eval-contract.ts'
import { EVALUATOR_CONFIGURATION_SCHEMA_VERSION } from '../../src/core/schemas/evaluator-configuration.ts'
import { ISOLATION_MANIFEST_SCHEMA_VERSION } from '../../src/core/schemas/isolation-manifest.ts'
import type { ProbeObservation } from '../../src/core/schemas/port-messages.ts'
import { PREFLIGHT_VERDICT_SCHEMA_VERSION } from '../../src/core/schemas/preflight-verdict.ts'
import { PRIVATE_ARTIFACT_MANIFEST_SCHEMA_VERSION } from '../../src/core/schemas/private-artifact-manifest.ts'
import { PROBE_SCHEMA_VERSION } from '../../src/core/schemas/probe.ts'
import { SCORING_POLICY_SCHEMA_VERSION } from '../../src/core/schemas/scoring-policy.ts'
import { SEALED_RUN_RECORD_SCHEMA_VERSION } from '../../src/core/schemas/sealed-run-record.ts'
import {
	corpusDigestFixture,
	evaluatorConfigurationFixture,
	isolationManifestBytes,
	isolationManifestFixtureForScore,
	loweredFloorPolicyForScore,
	passingPreflightVerdictForScore,
	privateArtifactManifestFixtureForScore,
	privateEntryBytes,
	scoreContractFixture,
	scoreProbeFixture,
	scoringPolicyFixtureForScore,
	sealedRunRecordFixtureForScore,
	twoBehaviorIsolationManifestFixtureForScore,
	twoBehaviorScoreContractFixture,
	twoBehaviorSealedRunRecordFixtureForScore,
	twoOracleIsolationManifestFixtureForScore,
	twoOracleScoreContractFixture,
	twoOracleSealedRunRecordFixtureForScore,
	unqualifiedProbeFixture,
	waivedScoreFixtures,
	waiversNaming,
} from '../application/fixtures/score-fixtures.ts'
import { repeatedIdentifierSharedOperation } from '../fixtures/duplicate-interface-identifier.ts'
import { fixedClock } from '../fixtures/fixed-clock.ts'
import {
	jsonBody,
	observationsFor,
	preflightContract,
	satisfiedPatches,
	seededProbe,
} from '../preflight/fixtures/observations.ts'
import { gateCContract } from '../schemas/fixtures/gate-c-contract.ts'

/**
 * A `node:path`-free normaliser standing in for `main.ts`'s `resolve`. It folds
 * the same things `resolve` folds, so a case here measures what production
 * measures. It deliberately does not model an alias no string fold can reach:
 * `sameFile` below is the member that answers those, and `main.ts` implements
 * it by comparing device and inode.
 */
const normalise = (path: string): string => {
	const rooted = path.startsWith('/')
	const segments: string[] = []
	for (const segment of path.split('/')) {
		if (segment === '' || segment === '.') continue
		if (segment === '..' && segments.length > 0 && segments.at(-1) !== '..') {
			segments.pop()
			continue
		}
		segments.push(segment)
	}
	return `${rooted ? '/' : ''}${segments.join('/')}`
}

type TestEnvironment = RunEnvironment & {
	readonly reads: (string | null)[]
	readonly writes: { path: string; body: string }[]
	readonly out: string[]
	readonly diagnostics: string[]
	readonly corpusRoots: string[]
}

/** `corpusFiles` is keyed by `privateRef` alone: no case here needs two roots to disagree about one reference. */
const environmentOf = (
	files: Readonly<Record<string, string>> = {},
	stdin = '',
	aliases: readonly (readonly [string, string])[] = [],
	corpusFiles: Readonly<Record<string, Uint8Array<ArrayBuffer>>> = {},
): TestEnvironment => {
	const reads: (string | null)[] = []
	const writes: { path: string; body: string }[] = []
	const out: string[] = []
	const diagnostics: string[] = []
	const corpusRoots: string[] = []
	return {
		reads,
		writes,
		out,
		diagnostics,
		corpusRoots,
		readInput: async (source) => {
			reads.push(source)
			if (source === null) return stdin
			const text = files[source]
			if (text === undefined) throw new Error(`the fixture has no ${source}`)
			return text
		},
		writeArtifact: async (path, body) => {
			writes.push({ path, body })
		},
		writeOut: (body) => {
			out.push(body)
		},
		writeDiagnostic: (line) => {
			diagnostics.push(line)
		},
		resolvePath: normalise,
		joinPath: (directory, name) => `${directory.replace(/\/+$/, '')}/${name}`,
		// The fixture map has no inodes, so two distinct spellings are two
		// distinct files here. `aliases` lets a case declare an alias pair the
		// way a symlink or a case-insensitive filesystem would present one.
		sameFile: async (left, right) =>
			aliases.some(
				(pair) =>
					(pair[0] === left && pair[1] === right) ||
					(pair[0] === right && pair[1] === left),
			),
		// A hand-written fake, never the real adapter (AD-30): `corpusFiles`
		// stands in for whatever bytes a `--corpus-root` would resolve to.
		corpusPort: (root) => {
			corpusRoots.push(root)
			return {
				resolve: async (request) => {
					const bytes = corpusFiles[request.privateRef]
					if (bytes === undefined) {
						throw new Error(
							`the fake corpus has no privateRef "${request.privateRef}"`,
						)
					}
					return { privateRef: request.privateRef, bytes }
				},
			}
		},
		clock: fixedClock(),
		signal: new AbortController().signal,
		version: '0.0.0-test',
	}
}

/** `main.ts`'s own derivation, so a case can assert the code a run exits with. */
const exitOf = (
	invocation: ParsedInvocation,
	outcome: CommandOutcome,
): number =>
	exitCodeFor(outcome, {
		strict: invocation.kind === 'run' && invocation.strict,
	})

const invoke = async (
	argv: readonly string[],
	environment: TestEnvironment,
	application?: ApplicationFacade,
) => {
	const invocation = parseArguments(argv)
	const { outcome } = await run(invocation, environment, application)
	return { invocation, outcome, exit: exitOf(invocation, outcome) }
}

/** The five entry points, recorded. Cases 60 through 62 count these calls. */
const facadeOf = (overrides: Partial<ApplicationFacade> = {}) => ({
	aggregateStrength: vi.fn(
		overrides.aggregateStrength ?? APPLICATION.aggregateStrength,
	),
	compile: vi.fn(overrides.compile ?? APPLICATION.compile),
	seal: vi.fn(overrides.seal ?? APPLICATION.seal),
	preflightFromObservations: vi.fn(
		overrides.preflightFromObservations ??
			APPLICATION.preflightFromObservations,
	),
	runScore: vi.fn(overrides.runScore ?? APPLICATION.runScore),
})

const CONTRACT_JSON = JSON.stringify(gateCContract)
const CONTRACT_INPUT = JSON.parse(CONTRACT_JSON) as unknown

const COMPILED_BYTES = serializeArtifact(
	compile(CONTRACT_INPUT),
	'EvalContract',
)
const SEALED_BYTES = serializeArtifact(
	seal(CONTRACT_INPUT),
	'SealedEvaluatorBrief',
)

const preflightPlan = planPreflight({
	contract: preflightContract,
	probes: [seededProbe],
	runId: 'run-1',
})

const FULL_OBSERVATIONS = observationsFor(
	preflightPlan.legs,
	satisfiedPatches(preflightPlan.legs),
)

/**
 * Literal, written from a green run and frozen, matching
 * `tests/application/preflight.test.ts`. Deriving these from `planPreflight`
 * would let a plan reduced to zero legs satisfy the diagnostic assertions.
 */
const PLANNED_LEG_IDS = [
	'create-a',
	'create-b',
	'read-a',
	'read-b',
	'list-a',
	'list-b',
	'preflight-control-observe',
	'preflight-control-observe-2',
	'fault-leg',
] as const

const PROBES_JSON = JSON.stringify([seededProbe])
const CONTRACT_FILE = JSON.stringify(preflightContract)

const preflightFiles = (
	observations: readonly ProbeObservation[] = FULL_OBSERVATIONS,
): Record<string, string> => ({
	'contract.json': CONTRACT_FILE,
	'probes.json': PROBES_JSON,
	'observations.json': JSON.stringify(observations),
})

const PREFLIGHT_ARGV = [
	'preflight',
	'--contract',
	'contract.json',
	'--probes',
	'probes.json',
	'--observations',
	'observations.json',
	'--run-id',
	'run-1',
] as const

const preflightArgv = (
	extra: readonly string[] = [],
	runId = 'run-1',
): string[] => [...PREFLIGHT_ARGV.slice(0, -1), runId, ...extra]

const verdictBytes = (
	observations: readonly ProbeObservation[] = FULL_OBSERVATIONS,
	runId = 'run-1',
): string =>
	serializeArtifact(
		preflightFromObservations({
			contract: preflightContract,
			probes: [seededProbe],
			runId,
			observations,
		}),
		'PreflightVerdict',
	)

/** `renderDiagnostic` over the lines `preflightFromObservations` emits. */
const preflightDiagnostics = (
	runId: string,
	options: { readonly missing?: readonly string[]; readonly passed: boolean },
): string[] => [
	...PLANNED_LEG_IDS.flatMap((legId) => [
		`eval-quality: preflight: ${runId}: leg "${legId}": planned`,
		`eval-quality: preflight: ${runId}: leg "${legId}": ${
			(options.missing ?? []).includes(legId) ? 'no observation' : 'observed'
		}`,
	]),
	`eval-quality: preflight: ${runId}: reduced ${PLANNED_LEG_IDS.length} leg(s): ${
		options.passed ? 'passed' : 'failed'
	}`,
]

/** The full set of `score` input files, all eight, keyed the way the CLI reads them. */
const scoreFiles = (
	overrides: Readonly<Record<string, string>> = {},
): Record<string, string> => ({
	'record.json': JSON.stringify(sealedRunRecordFixtureForScore),
	'contract.json': JSON.stringify(scoreContractFixture),
	'probe.json': JSON.stringify(scoreProbeFixture),
	'preflight-verdict.json': JSON.stringify(passingPreflightVerdictForScore),
	'policy.json': JSON.stringify(scoringPolicyFixtureForScore),
	'isolation-manifest.json': JSON.stringify(isolationManifestFixtureForScore),
	'evaluator-configuration.json': JSON.stringify(evaluatorConfigurationFixture),
	'private-manifest.json': JSON.stringify(
		privateArtifactManifestFixtureForScore,
	),
	...overrides,
})

const SCORE_ARGV = [
	'score',
	'--record',
	'record.json',
	'--contract',
	'contract.json',
	'--probe',
	'probe.json',
	'--preflight-verdict',
	'preflight-verdict.json',
	'--policy',
	'policy.json',
	'--isolation-manifest',
	'isolation-manifest.json',
	'--evaluator-configuration',
	'evaluator-configuration.json',
	'--corpus-digest',
	corpusDigestFixture,
	'--corpus-root',
	'/corpus',
] as const

/** The bytes the fixture record's and manifest's `privateRef`s resolve to, keyed for `environmentOf`'s `corpusFiles` parameter. */
const SCORE_CORPUS_FILES: Readonly<Record<string, Uint8Array<ArrayBuffer>>> = {
	'opaque:isolation-manifest-1': isolationManifestBytes,
	'opaque:private-entry-1': privateEntryBytes,
}

describe('run: the happy paths', () => {
	it('case 57: compile writes the serialized contract to stdout and exits 0', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const { outcome, exit } = await invoke(
			['compile', '--in', 'contract.json'],
			environment,
		)
		expect(environment.out).toEqual([COMPILED_BYTES])
		expect(
			(JSON.parse(COMPILED_BYTES) as { contractId: string }).contractId,
		).toBe('exports-api-v1')
		expect(COMPILED_BYTES.endsWith('\n')).toBe(true)
		expect(outcome).toEqual({ kind: 'artifact' })
		expect(exit).toBe(EXIT_OK)
	})

	it('case 58: seal writes the serialized brief to stdout and exits 0', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const { outcome, exit } = await invoke(
			['seal', '--in', 'contract.json'],
			environment,
		)
		expect(environment.out).toEqual([SEALED_BYTES])
		expect(
			(JSON.parse(SEALED_BYTES) as { contractDigest: string }).contractDigest,
		).toMatch(/^sha256:[0-9a-f]{64}$/)
		expect(outcome).toEqual({ kind: 'artifact' })
		expect(exit).toBe(EXIT_OK)
	})

	it('case 59: preflight writes the serialized verdict to stdout and exits 0', async () => {
		const environment = environmentOf(preflightFiles())
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(environment.out).toEqual([verdictBytes()])
		expect((JSON.parse(verdictBytes()) as { runId: string }).runId).toBe(
			'run-1',
		)
		expect(outcome).toEqual({ kind: 'preflight', passed: true })
		expect(exit).toBe(EXIT_OK)
	})
})

describe('run: exactly one orchestration call', () => {
	it('case 60: compile calls the facade compile once with the parsed input and the strict option', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf()
		await invoke(['compile', '--in', 'contract.json'], environment, facade)
		expect(facade.compile).toHaveBeenCalledTimes(1)
		expect(facade.compile).toHaveBeenCalledWith(CONTRACT_INPUT, {
			strict: true,
		})
		expect(facade.seal).not.toHaveBeenCalled()
		expect(facade.preflightFromObservations).not.toHaveBeenCalled()
	})

	// `application/seal.ts` compiles before it seals. That compile is inside
	// the one call, so the facade's own `compile` stays untouched.
	it('case 61: seal calls the facade seal once and the facade compile never', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf()
		await invoke(['seal', '--in', 'contract.json'], environment, facade)
		expect(facade.seal).toHaveBeenCalledTimes(1)
		expect(facade.seal).toHaveBeenCalledWith(CONTRACT_INPUT, { strict: true })
		expect(facade.compile).not.toHaveBeenCalled()
		expect(facade.preflightFromObservations).not.toHaveBeenCalled()
	})

	it('case 62: preflight calls the facade entry once with its three inputs, the run id, and a sink', async () => {
		const environment = environmentOf(preflightFiles())
		const facade = facadeOf()
		await invoke(preflightArgv(), environment, facade)
		expect(facade.preflightFromObservations).toHaveBeenCalledTimes(1)
		const options = facade.preflightFromObservations.mock.calls[0]?.[0] as
			| PreflightFromObservationsOptions
			| undefined
		expect(options?.contract).toEqual(JSON.parse(CONTRACT_FILE))
		expect(options?.probes).toEqual(JSON.parse(PROBES_JSON))
		expect(options?.observations).toEqual(FULL_OBSERVATIONS)
		expect(options?.runId).toBe('run-1')
		expect(typeof options?.sink).toBe('function')
		expect(facade.compile).not.toHaveBeenCalled()
		expect(facade.seal).not.toHaveBeenCalled()
	})
})

describe('run: the I/O counts', () => {
	// AC 12 rule 5: one read to end per input key. A stream transform would
	// show up here as a second call for the same source.
	it('case 63: compile reads its one input once, writes no file, and writes stdout once', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(['compile', '--in', 'contract.json'], environment)
		expect(environment.reads).toEqual(['contract.json'])
		expect(environment.writes).toHaveLength(0)
		expect(environment.out).toHaveLength(1)
		expect(environment.diagnostics).toHaveLength(0)

		// An absent `--in` reads stdin, still exactly once.
		const piped = environmentOf({}, CONTRACT_JSON)
		await invoke(['compile'], piped)
		expect(piped.reads).toEqual([null])
		expect(piped.out).toEqual([COMPILED_BYTES])
	})

	it('case 64: preflight reads each of its three inputs exactly once and writes one file', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv(['--out', 'run-42']), environment)
		expect(environment.reads).toEqual([
			'contract.json',
			'probes.json',
			'observations.json',
		])
		expect(new Set(environment.reads).size).toBe(environment.reads.length)
		expect(environment.writes).toHaveLength(1)
		expect(environment.out).toHaveLength(0)
		expect(environment.diagnostics).toHaveLength(PLANNED_LEG_IDS.length * 2 + 1)
	})
})

describe('run: where the artifact goes', () => {
	it('case 65: without --out the artifact goes to stdout and nothing is written', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv(), environment)
		expect(environment.out).toEqual([verdictBytes()])
		expect(environment.writes).toEqual([])
		// Diagnostics go to the diagnostic stream either way.
		expect(environment.diagnostics).toEqual(
			preflightDiagnostics('run-1', { passed: true }),
		)
	})

	it('case 66: with --out the artifact is written and stdout stays silent', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv(['--out', 'run-42']), environment)
		expect(environment.writes).toEqual([
			{ path: 'run-42/preflight-verdict.json', body: verdictBytes() },
		])
		expect(environment.out).toEqual([])
		expect(environment.diagnostics).toEqual(
			preflightDiagnostics('run-1', { passed: true }),
		)
	})

	it('case 67: --out without a .json suffix is a directory taking <target>/<kind>.json', async () => {
		const contractFiles = { 'contract.json': CONTRACT_JSON }
		const compiled = environmentOf(contractFiles)
		await invoke(
			['compile', '--in', 'contract.json', '--out', 'run-42'],
			compiled,
		)
		const sealed = environmentOf(contractFiles)
		await invoke(['seal', '--in', 'contract.json', '--out', 'run-42'], sealed)
		const preflighted = environmentOf(preflightFiles())
		await invoke(preflightArgv(['--out', 'run-42']), preflighted)
		expect([
			compiled.writes[0]?.path,
			sealed.writes[0]?.path,
			preflighted.writes[0]?.path,
		]).toEqual([
			'run-42/eval-contract.json',
			'run-42/sealed-evaluator-brief.json',
			'run-42/preflight-verdict.json',
		])
	})

	it('case 68: --out ending in .json is the file path, written exactly', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(
			['compile', '--in', 'contract.json', '--out', 'run-42/named.json'],
			environment,
		)
		expect(environment.writes).toEqual([
			{ path: 'run-42/named.json', body: COMPILED_BYTES },
		])
		const sealed = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(
			['seal', '--in', 'contract.json', '--out', 'brief.json'],
			sealed,
		)
		expect(sealed.writes[0]?.path).toBe('brief.json')
	})
})

// AC 12 rule 1: artifacts, help, and the version go to stdout; diagnostics and
// errors go to stderr. `main.ts` binds the two writers to the two streams, so
// the split is asserted here through the writers themselves.
describe('run: the stream split', () => {
	it('case 69: an artifact, help, and the version reach writeOut and never the diagnostic stream', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv(), environment)
		expect(environment.out).toEqual([verdictBytes()])
		// The same run emits diagnostics; not one of them carries artifact text.
		expect(environment.diagnostics.length).toBeGreaterThan(0)
		for (const line of environment.diagnostics) {
			expect(line.startsWith('eval-quality: preflight: ')).toBe(true)
			expect(line).not.toContain('"checks"')
		}

		const helped = environmentOf()
		await invoke(['--help'], helped)
		expect(helped.out).toHaveLength(1)
		expect(helped.diagnostics).toEqual([])

		const versioned = environmentOf()
		await invoke(['--version'], versioned)
		expect(versioned.out).toEqual(['0.0.0-test\n'])
		expect(versioned.diagnostics).toEqual([])
	})

	it('case 70: a usage error, a fault, and a pre-flight diagnostic reach writeDiagnostic and never stdout', async () => {
		const usage = environmentOf()
		await invoke(['compile', '--out'], usage)
		expect(usage.diagnostics).toEqual([
			'eval-quality: usage: --out requires a value',
		])
		expect(usage.out).toEqual([])

		const faulted = environmentOf({ 'contract.json': 'not json' })
		await invoke(['compile', '--in', 'contract.json'], faulted)
		expect(faulted.diagnostics).toHaveLength(1)
		expect(faulted.out).toEqual([])

		// With the artifact going to a file, stdout takes nothing at all while
		// the diagnostic stream still takes every line.
		const preflighted = environmentOf(preflightFiles())
		await invoke(preflightArgv(['--out', 'run-42']), preflighted)
		expect(preflighted.out).toEqual([])
		expect(preflighted.diagnostics).toEqual(
			preflightDiagnostics('run-1', { passed: true }),
		)
	})
})

describe('run: the error mappings', () => {
	// AD-28: `schema-parse-failure` covers an artifact that does not parse, and
	// the CLI is the boundary that deserializes. Exit 5, never 64.
	it('case 71: malformed JSON is a schema-parse-failure fault naming the input artifact, exit 5', async () => {
		const environment = environmentOf({ 'contract.json': '{ "contractId": ' })
		const { outcome, exit } = await invoke(
			['compile', '--in', 'contract.json'],
			environment,
		)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toMatch(
			/^eval-quality: schema-parse-failure: EvalContract: --in is not JSON: /,
		)
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])

		// The artifact path follows the input key, so a broken observation file
		// names `ProbeObservation` rather than `EvalContract`.
		const preflighted = environmentOf({
			...preflightFiles(),
			'observations.json': 'not json at all',
		})
		const broken = await invoke(preflightArgv(), preflighted)
		expect(broken.outcome).toEqual({ kind: 'fault' })
		expect(preflighted.diagnostics[0]).toMatch(
			/^eval-quality: schema-parse-failure: ProbeObservation: --observations is not JSON: /,
		)
	})

	it('a contract stamped one version below reaches preflight as a schema-version-mismatch fault, exit 5', async () => {
		const stale = EVAL_CONTRACT_SCHEMA_VERSION - 1
		const environment = environmentOf({
			...preflightFiles(),
			'contract.json': JSON.stringify({
				...preflightContract,
				schemaVersion: stale,
			}),
		})
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: EvalContract.schemaVersion: carries "schemaVersion" ${stale} where this build reads ${EVAL_CONTRACT_SCHEMA_VERSION}`,
		)
		expect(environment.out).toEqual([])
	})

	it('a previous-shape probe stamped one version below reaches preflight as a schema-version-mismatch fault, exit 5', async () => {
		const stale = PROBE_SCHEMA_VERSION - 1
		const { qualification: _dropped, ...previousShape } = seededProbe
		const environment = environmentOf({
			...preflightFiles(),
			'probes.json': JSON.stringify([
				{ ...previousShape, schemaVersion: stale },
			]),
		})
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: Probe[probeId=${seededProbe.probeId}].schemaVersion: carries "schemaVersion" ${stale} where this build reads ${PROBE_SCHEMA_VERSION}`,
		)
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('a contract stamped one version below is a schema-version-mismatch fault, exit 5', async () => {
		const stale = EVAL_CONTRACT_SCHEMA_VERSION - 1
		const environment = environmentOf({
			// A shape that fails the parse too: only a stamp read ahead of the parse
			// names the version.
			'contract.json': JSON.stringify({ schemaVersion: stale }),
		})
		const { outcome, exit } = await invoke(
			['compile', '--in', 'contract.json'],
			environment,
		)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: EvalContract.schemaVersion: carries "schemaVersion" ${stale} where this build reads ${EVAL_CONTRACT_SCHEMA_VERSION}`,
		)
		expect(environment.out).toEqual([])
	})

	// The contract that used to compile and then fault in `seal` as an anonymous
	// `schema-parse-failure`. The real application runs here, so the refusal is
	// the engine's own, at the same exit as any compile-time structural error.
	it.each(['compile', 'seal'])(
		'a repeated interface identifier exits 4 as duplicate-interface-identifier from %s, before any seal fault',
		async (command) => {
			const environment = environmentOf({
				'contract.json': JSON.stringify(repeatedIdentifierSharedOperation()),
			})
			const { outcome, exit } = await invoke(
				[command, '--in', 'contract.json'],
				environment,
			)
			expect(outcome).toEqual({ kind: 'structural-failure' })
			expect(exit).toBe(EXIT_STRUCTURAL_FAILURE)
			expect(environment.diagnostics).toHaveLength(1)
			expect(environment.diagnostics[0]).toMatch(
				/^eval-quality: duplicate-interface-identifier: EvalContract\.permittedInterfaces\[1\]\.logicalId: "thing-api" is already the identifier of permittedInterfaces\[0\]/,
			)
			expect(environment.diagnostics[0]).not.toContain('schema-parse-failure')
			expect(environment.out).toEqual([])
			expect(environment.writes).toEqual([])
		},
	)

	// `preflight` never compiles: it parses the contract and plans from it, so the
	// plan is the gate a hand-assembled contract meets.
	it('a repeated interface identifier exits 4 as duplicate-interface-identifier from preflight', async () => {
		const environment = environmentOf({
			...preflightFiles(),
			'contract.json': JSON.stringify(repeatedIdentifierSharedOperation()),
		})
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'structural-failure' })
		expect(exit).toBe(EXIT_STRUCTURAL_FAILURE)
		expect(environment.diagnostics).toHaveLength(1)
		expect(environment.diagnostics[0]).toMatch(
			/^eval-quality: duplicate-interface-identifier: EvalContract\.permittedInterfaces\[1\]\.logicalId: "thing-api" is already the identifier of permittedInterfaces\[0\]/,
		)
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('case 72: a StructuralFailure maps to structural-failure and exit 4', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf({
			compile: () => {
				throw new StructuralFailure(
					'missing-requirement-linkage',
					'EvalContract.behaviors[id=B-001]',
					'the behaviour links no requirement and no risk',
				)
			},
		})
		const { outcome, exit } = await invoke(
			['compile', '--in', 'contract.json'],
			environment,
			facade,
		)
		expect(outcome).toEqual({ kind: 'structural-failure' })
		expect(exit).toBe(EXIT_STRUCTURAL_FAILURE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: missing-requirement-linkage: EvalContract.behaviors[id=B-001]: the behaviour links no requirement and no risk',
		])
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('case 73: a RuntimeFault maps to fault and exit 5', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf({
			seal: () => {
				throw new RuntimeFault(
					'schema-parse-failure',
					'EvalContract',
					'the contract compiles but cannot be sealed: duplicate oracleId',
				)
			},
		})
		const { outcome, exit } = await invoke(
			['seal', '--in', 'contract.json'],
			environment,
			facade,
		)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics).toEqual([
			'eval-quality: schema-parse-failure: EvalContract: the contract compiles but cannot be sealed: duplicate oracleId',
		])
		expect(environment.out).toEqual([])
	})

	// A defect in our own code surfaces as a stack. Swallowing it into exit 5
	// would let a bug read as a caller's bad input.
	it('case 74: a seeded TypeError is rethrown rather than mapped to an exit code', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf({
			compile: () => {
				throw new TypeError('a seeded defect in our own code')
			},
		})
		await expect(
			invoke(['compile', '--in', 'contract.json'], environment, facade),
		).rejects.toThrow(TypeError)
		expect(environment.diagnostics).toEqual([])
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('a colliding path carrying a control character stays on the one usage line', async () => {
		const environment = environmentOf({ 'odd\nname.json': CONTRACT_JSON })
		await invoke(
			['compile', '--in', 'odd\nname.json', '--out', 'odd\nname.json'],
			environment,
		)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --out resolves to "odd\\nname.json", which is also --in "odd\\nname.json"',
		])
	})

	it('case 75: an --out colliding with an input is a usage error naming both sides, exit 64', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const { outcome, exit } = await invoke(
			['compile', '--in', './contract.json', '--out', 'contract.json'],
			environment,
		)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --out resolves to "contract.json", which is also --in "./contract.json"',
		])
		// The check runs before the read, so a colliding invocation opens nothing.
		expect(environment.reads).toEqual([])
		expect(environment.writes).toEqual([])

		// The joined directory target collides the same way.
		const directory = environmentOf({
			'out/eval-contract.json': CONTRACT_JSON,
		})
		await invoke(
			['compile', '--in', 'out/eval-contract.json', '--out', './out'],
			directory,
		)
		expect(directory.diagnostics).toEqual([
			'eval-quality: usage: --out resolves to "out/eval-contract.json", which is also --in "out/eval-contract.json"',
		])
	})
})

describe('run: the pre-flight passthrough', () => {
	it('case 76: --run-id reaches the verdict and its diagnostics', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv([], 'run-76'), environment)
		expect(environment.out).toEqual([verdictBytes(FULL_OBSERVATIONS, 'run-76')])
		expect(
			(JSON.parse(environment.out[0] as string) as { runId: string }).runId,
		).toBe('run-76')
		for (const line of environment.diagnostics) {
			expect(line.startsWith('eval-quality: preflight: run-76: ')).toBe(true)
		}
	})

	it('case 77: the sink routes every planned and observed line to the diagnostic stream', async () => {
		const environment = environmentOf(preflightFiles())
		await invoke(preflightArgv(), environment)
		expect(environment.diagnostics).toEqual(
			preflightDiagnostics('run-1', { passed: true }),
		)
	})
})

describe('run: the three observation shapes', () => {
	// AD-10: a partially probed plan is a failed verdict, and a failed
	// pre-flight invalidates the run rather than becoming a contract verdict.
	it('case 78: a partial observation array gives a failed verdict and exit 3', async () => {
		const partial = FULL_OBSERVATIONS.filter(
			(observation) => observation.probeId !== 'read-a',
		)
		const environment = environmentOf(preflightFiles(partial))
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'preflight', passed: false })
		expect(exit).toBe(EXIT_INVALID)
		expect(environment.out).toEqual([verdictBytes(partial)])
		expect(environment.diagnostics).toEqual(
			preflightDiagnostics('run-1', { missing: ['read-a'], passed: false }),
		)
	})

	// `ProbeRequest.probeId` is echoed unchanged by contract, so a wholly
	// unanswered plan means the port broke that contract.
	it('case 79: an empty observation array is a port-contract-violation fault and exit 5', async () => {
		const environment = environmentOf(preflightFiles([]))
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics.at(-1)).toBe(
			`eval-quality: port-contract-violation: PreflightVerdict: no observation echoed any of the ${PLANNED_LEG_IDS.length} planned probe ids, so no fixture was observed`,
		)
		expect(environment.out).toEqual([])
	})

	it('case 80: an observation array answering no planned leg gives the same fault', async () => {
		const unplanned = FULL_OBSERVATIONS.map((observation) => ({
			...observation,
			probeId: `unplanned-${observation.probeId}`,
		}))
		const environment = environmentOf(preflightFiles(unplanned))
		const { outcome, exit } = await invoke(preflightArgv(), environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics.at(-1)).toBe(
			`eval-quality: port-contract-violation: PreflightVerdict: no observation echoed any of the ${PLANNED_LEG_IDS.length} planned probe ids, so no fixture was observed`,
		)
		expect(environment.out).toEqual([])
	})
})

describe('run: NFR9 at the boundary', () => {
	it('case 81: the same input twice serializes to identical bytes', async () => {
		const first = environmentOf({ 'contract.json': CONTRACT_JSON })
		const second = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(['compile', '--in', 'contract.json'], first)
		await invoke(['compile', '--in', 'contract.json'], second)
		expect(first.out).toEqual(second.out)

		const firstVerdict = environmentOf(preflightFiles())
		const secondVerdict = environmentOf(preflightFiles())
		await invoke(preflightArgv(), firstVerdict)
		await invoke(preflightArgv(), secondVerdict)
		expect(firstVerdict.out).toEqual(secondVerdict.out)
		expect(firstVerdict.diagnostics).toEqual(secondVerdict.diagnostics)
	})

	/**
	 * The permutation family. The unique-`probeId` half passes on the binding
	 * `reducePreflight` already does. The duplicate half is the one AD-30:445
	 * names: an arbitrary tie-break is stable within a process, and last-write-
	 * wins over a repeated `probeId` makes the order decide the verdict. A
	 * `probeId` echoed twice is not an echo, so both orders must land on the
	 * same `port-contract-violation` naming the repeat (AC 17).
	 */
	it('case 82: a permuted observation array gives an identical outcome', async () => {
		const forward = environmentOf(preflightFiles())
		const reversed = environmentOf(
			preflightFiles([...FULL_OBSERVATIONS].reverse()),
		)
		await invoke(preflightArgv(), forward)
		await invoke(preflightArgv(), reversed)
		expect(forward.out).toEqual(reversed.out)

		const readA = FULL_OBSERVATIONS.find(
			(observation) => observation.probeId === 'read-a',
		) as ProbeObservation
		const duplicated = [
			...FULL_OBSERVATIONS,
			{ ...readA, body: jsonBody({ id: 't-2', value: 'alpha' }) },
		]
		const duplicateForward = environmentOf(preflightFiles(duplicated))
		const duplicateReversed = environmentOf(
			preflightFiles([...duplicated].reverse()),
		)
		const first = await invoke(preflightArgv(), duplicateForward)
		const second = await invoke(preflightArgv(), duplicateReversed)
		expect(first.outcome).toEqual(second.outcome)
		expect(duplicateForward.out).toEqual(duplicateReversed.out)
		expect(duplicateForward.diagnostics).toEqual(duplicateReversed.diagnostics)
		expect(first.outcome).toEqual({ kind: 'fault' })
		expect(duplicateForward.diagnostics.at(-1)).toMatch(
			/^eval-quality: port-contract-violation: PreflightVerdict: .*"?read-a"?/,
		)
	})
})

describe('run: the two strict flags', () => {
	it('case 83: --strict-inputs reaches the application call as options.strict true', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf()
		await invoke(
			['compile', '--in', 'contract.json', '--strict-inputs'],
			environment,
			facade,
		)
		expect(facade.compile).toHaveBeenCalledWith(CONTRACT_INPUT, {
			strict: true,
		})

		// The default is on, so an invocation naming neither flag agrees.
		const defaulted = facadeOf()
		await invoke(
			['compile', '--in', 'contract.json'],
			environmentOf({ 'contract.json': CONTRACT_JSON }),
			defaulted,
		)
		expect(defaulted.compile).toHaveBeenCalledWith(CONTRACT_INPUT, {
			strict: true,
		})
	})

	it('case 84: --no-strict-inputs reaches the application call as options.strict false', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf()
		await invoke(
			['compile', '--in', 'contract.json', '--no-strict-inputs'],
			environment,
			facade,
		)
		expect(facade.compile).toHaveBeenCalledWith(CONTRACT_INPUT, {
			strict: false,
		})

		const sealed = facadeOf()
		await invoke(
			['seal', '--in', 'contract.json', '--no-strict-inputs'],
			environmentOf({ 'contract.json': CONTRACT_JSON }),
			sealed,
		)
		expect(sealed.seal).toHaveBeenCalledWith(CONTRACT_INPUT, { strict: false })
	})

	// AD-4's input strictness and AD-21's gate promotion share a word and
	// nothing else: `--strict` lands in `exitCodeFor` and never in the call.
	it('case 85: --strict reaches exitCodeFor and never the application call', async () => {
		const environment = environmentOf({ 'contract.json': CONTRACT_JSON })
		const facade = facadeOf()
		const { invocation } = await invoke(
			['compile', '--in', 'contract.json', '--strict', '--no-strict-inputs'],
			environment,
			facade,
		)
		expect(invocation.kind === 'run' && invocation.strict).toBe(true)
		expect(facade.compile).toHaveBeenCalledWith(CONTRACT_INPUT, {
			strict: false,
		})
		const concerns: CommandOutcome = {
			kind: 'verdict',
			verdict: 'CONCERNS',
			exitCode: EXIT_OK,
			strictPromotable: true,
		}
		expect(exitOf(invocation, concerns)).toBe(EXIT_CONCERNS_PROMOTED)
		expect(
			exitOf(parseArguments(['compile', '--in', 'contract.json']), concerns),
		).toBe(EXIT_OK)
		expect(
			exitOf(invocation, {
				kind: 'verdict',
				verdict: 'FAIL',
				exitCode: EXIT_FAIL,
				strictPromotable: true,
			}),
		).toBe(EXIT_FAIL)
	})

	// Neither command carries a run identifier, so any line either wrote would
	// name no run and no stage.
	it('case 86: compile and seal write nothing to the diagnostic stream on success', async () => {
		const compiled = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(['compile', '--in', 'contract.json'], compiled)
		const sealed = environmentOf({ 'contract.json': CONTRACT_JSON })
		await invoke(['seal', '--in', 'contract.json', '--out', 'run-42'], sealed)
		expect(compiled.diagnostics).toEqual([])
		expect(sealed.diagnostics).toEqual([])
	})
})

describe('run: help and version', () => {
	it('case 87: help and version render through the environment writers', async () => {
		const environment = environmentOf()
		const { outcome, exit } = await invoke(['--help'], environment)
		expect(environment.out).toHaveLength(1)
		const help = environment.out[0] as string
		expect(help.endsWith('\n')).toBe(true)
		expect(help).toContain('Usage:')
		// Driven off `COMMANDS`, so a command missing from the grammar fails here.
		for (const command of COMMANDS) {
			expect(help).toContain(`eval-quality ${command}`)
		}
		expect(environment.diagnostics).toEqual([])
		expect(outcome).toEqual({ kind: 'artifact' })
		expect(exit).toBe(EXIT_OK)

		// `help <command>` narrows to that command's flags.
		const scoped = environmentOf()
		await invoke(['help', 'compile'], scoped)
		expect(scoped.out[0]).toContain('--strict-inputs')
		expect(scoped.out[0]).not.toContain('--observations')

		const versioned = environmentOf()
		const version = await invoke(['--version'], versioned)
		expect(versioned.out).toEqual(['0.0.0-test\n'])
		expect(versioned.diagnostics).toEqual([])
		expect(version.exit).toBe(EXIT_OK)
	})

	it('case 88: help carries all seven exit codes', async () => {
		const codes = [
			EXIT_OK,
			EXIT_CONCERNS_PROMOTED,
			EXIT_FAIL,
			EXIT_INVALID,
			EXIT_STRUCTURAL_FAILURE,
			EXIT_FAULT,
			EXIT_USAGE,
		]
		expect(new Set(codes).size).toBe(7)
		for (const argv of [
			['--help'],
			['help', 'compile'],
			['help', 'preflight'],
		]) {
			const environment = environmentOf()
			await invoke(argv, environment)
			const help = environment.out[0] as string
			for (const code of codes) {
				expect(help).toMatch(new RegExp(`^ {2}${code} +\\S`, 'm'))
			}
			// AC 12 rule 4: the table `--help` prints and the one the README
			// carries are one string, so the two cannot drift.
			expect(help).toContain(EXIT_CODE_TABLE)
		}
	})

	// Outside AC 17's range: added after a review found that two spellings of
	// one file passed the collision check and the command overwrote its own
	// input. `resolvePath` folds what a string can fold; `sameFile` answers the
	// aliases it cannot, and this case pins that `collides` consults it.
	it('case 176: an alias no path fold reaches is still a collision', async () => {
		const environment = environmentOf({ 'link.json': CONTRACT_JSON }, '', [
			['link.json', 'artifact.json'],
		])
		const { outcome, exit } = await invoke(
			['compile', '--in', 'link.json', '--out', 'artifact.json'],
			environment,
		)

		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.writes).toEqual([])
		// Without the alias the two are distinct files and the write happens.
		const distinct = environmentOf({ 'link.json': CONTRACT_JSON })
		const second = await invoke(
			['compile', '--in', 'link.json', '--out', 'artifact.json'],
			distinct,
		)
		expect(second.outcome).toEqual({ kind: 'artifact' })
		expect(distinct.writes).toHaveLength(1)
	})
})

describe('run: the score command (Story 8.4)', () => {
	it('writes evidence-artifact.json and exits 0 on the clean PASS chain', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		const { outcome, exit } = await invoke(
			[...SCORE_ARGV, '--out', 'run-42'],
			environment,
		)
		expect(environment.writes).toHaveLength(1)
		expect(environment.writes[0]?.path).toBe('run-42/evidence-artifact.json')
		const artifact = JSON.parse(environment.writes[0]?.body ?? '{}') as {
			readonly exitCode: number
			readonly mode: string
			readonly productionVerdict: string
		}
		expect(artifact.mode).toBe('production')
		expect(artifact.productionVerdict).toBe('PASS')
		expect(artifact.exitCode).toBe(0)
		expect(outcome).toEqual({
			kind: 'verdict',
			verdict: 'PASS',
			exitCode: EXIT_OK,
			strictPromotable: true,
		})
		expect(exit).toBe(EXIT_OK)
		expect(environment.corpusRoots).toEqual(['/corpus'])
	})

	it('reads repeated --record flags as one comparable three-trial score', async () => {
		const environment = environmentOf(
			scoreFiles({
				'trial-2.json': JSON.stringify({
					...sealedRunRecordFixtureForScore,
					trialIndex: 2,
				}),
				'trial-3.json': JSON.stringify({
					...sealedRunRecordFixtureForScore,
					trialIndex: 3,
				}),
				'policy.json': JSON.stringify({
					...scoringPolicyFixtureForScore,
					minimumTrialCount: 3,
				}),
			}),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const facade = facadeOf()
		const { exit } = await invoke(
			[...SCORE_ARGV, '--record', 'trial-2.json', '--record', 'trial-3.json'],
			environment,
			facade,
		)
		expect(exit).toBe(EXIT_OK)
		expect(facade.runScore).toHaveBeenCalledTimes(1)
		expect(facade.runScore).toHaveBeenCalledWith(
			expect.objectContaining({
				record: [
					sealedRunRecordFixtureForScore,
					{ ...sealedRunRecordFixtureForScore, trialIndex: 2 },
					{ ...sealedRunRecordFixtureForScore, trialIndex: 3 },
				],
			}),
		)
		const artifact = JSON.parse(environment.out[0] ?? '{}') as {
			readonly strength: { readonly comparable: boolean }
			readonly trials: { readonly completed: number }
		}
		expect(artifact.trials.completed).toBe(3)
		expect(artifact.strength.comparable).toBe(true)
		expect(environment.reads).toEqual(
			expect.arrayContaining(['record.json', 'trial-2.json', 'trial-3.json']),
		)
	})

	it('identifies the malformed source among repeated --record flags', async () => {
		const environment = environmentOf(
			scoreFiles({
				'trial-2.json': '{ "trialIndex": ',
			}),
		)
		const { outcome, exit } = await invoke(
			[...SCORE_ARGV, '--record', 'trial-2.json'],
			environment,
		)

		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toMatch(
			/^eval-quality: schema-parse-failure: SealedRunRecord: --record "trial-2\.json" is not JSON: /,
		)
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('refuses an output path that collides with any repeated record path', async () => {
		const environment = environmentOf()
		const { outcome, exit } = await invoke(
			[...SCORE_ARGV, '--record', 'trial-2.json', '--out', 'trial-2.json'],
			environment,
		)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --out resolves to "trial-2.json", which is also --record "trial-2.json"',
		])
		expect(environment.reads).toEqual([])
	})

	it('exits 3 on the Invalid rung and writes nothing at all', async () => {
		const environment = environmentOf(
			scoreFiles({
				'preflight-verdict.json': JSON.stringify({
					...passingPreflightVerdictForScore,
					passed: false,
				}),
			}),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(
			[...SCORE_ARGV, '--out', 'run-42'],
			environment,
		)
		expect(environment.writes).toEqual([])
		expect(environment.out).toEqual([])
		expect(environment.diagnostics).toEqual([
			'eval-quality: invalid: pre-flight verdict did not pass',
		])
		expect(outcome).toEqual({
			kind: 'verdict',
			verdict: null,
			exitCode: EXIT_INVALID,
			strictPromotable: true,
		})
		expect(exit).toBe(EXIT_INVALID)
	})

	it('omitting --isolation-manifest alone writes its Invalid basis to the diagnostic stream and no artifact', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		const { outcome, exit } = await invoke(
			[
				...SCORE_ARGV.filter(
					(token) =>
						token !== '--isolation-manifest' &&
						token !== 'isolation-manifest.json',
				),
				'--out',
				'run-42',
			],
			environment,
		)
		expect(exit).toBe(EXIT_INVALID)
		expect(outcome).toEqual({
			kind: 'verdict',
			verdict: null,
			exitCode: EXIT_INVALID,
			strictPromotable: true,
		})
		// The Invalid rung mints no artifact, so without these lines a caller
		// holding exit 3 has no reason anywhere.
		expect(environment.diagnostics).toEqual([
			'eval-quality: invalid: isolation manifest violation: isolation manifest absent',
		])
		expect(environment.writes).toEqual([])
		expect(environment.out).toEqual([])
	})

	it('omitting --isolation-manifest and --evaluator-configuration is legal syntax that still invalidates the run', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		const { outcome, exit } = await invoke(
			[
				'score',
				'--record',
				'record.json',
				'--contract',
				'contract.json',
				'--probe',
				'probe.json',
				'--preflight-verdict',
				'preflight-verdict.json',
				'--policy',
				'policy.json',
				'--corpus-digest',
				corpusDigestFixture,
				'--corpus-root',
				'/corpus',
			],
			environment,
		)
		expect(outcome).toEqual({
			kind: 'verdict',
			verdict: null,
			exitCode: EXIT_INVALID,
			strictPromotable: true,
		})
		expect(exit).toBe(EXIT_INVALID)
		expect(environment.diagnostics).toEqual([
			'eval-quality: invalid: isolation manifest violation: isolation manifest absent',
			'eval-quality: invalid: evaluator configuration absent',
		])
	})

	it('an unqualified probe writes its reason code to the diagnostic stream and exits 3', async () => {
		const environment = environmentOf(
			scoreFiles({ 'probe.json': JSON.stringify(unqualifiedProbeFixture) }),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(exit).toBe(EXIT_INVALID)
		expect(outcome).toEqual({
			kind: 'verdict',
			verdict: null,
			exitCode: EXIT_INVALID,
			strictPromotable: true,
		})
		// Without the first line the run reports `infrastructure-error` on
		// every oracle and names no reason anywhere. The rest is the ladder's
		// Invalid basis, one line per oracle the rejection resolved.
		expect(environment.diagnostics[0]).toMatch(
			/^eval-quality: signature-absent: Probe\[probeId=P-001\]\.defectSignature: /,
		)
		expect(environment.diagnostics.slice(1)).toEqual(
			scoreContractFixture.oracles.map(
				(oracle) =>
					`eval-quality: invalid: oracle ${oracle.id} resolved infrastructure-error`,
			),
		)
		expect(environment.out).toEqual([])
	})

	it('a qualified probe writes nothing to the diagnostic stream', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		await invoke(SCORE_ARGV, environment)
		expect(environment.diagnostics).toEqual([])
	})

	it('a --private-manifest entry needing a port with no --corpus-root is a usage error naming the flag', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		const { outcome, exit } = await invoke(
			[
				'score',
				'--record',
				'record.json',
				'--contract',
				'contract.json',
				'--probe',
				'probe.json',
				'--preflight-verdict',
				'preflight-verdict.json',
				'--policy',
				'policy.json',
				'--private-manifest',
				'private-manifest.json',
				'--corpus-digest',
				corpusDigestFixture,
			],
			environment,
		)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics[0]).toContain('--corpus-root')
		expect(environment.writes).toEqual([])
	})

	it('a private reference on a later record still requires --corpus-root', async () => {
		const publicRecord = {
			...sealedRunRecordFixtureForScore,
			isolationManifestArtifact: {
				...sealedRunRecordFixtureForScore.isolationManifestArtifact,
				storage: 'public' as const,
				path: 'manifest.json',
				privateRef: null,
			},
		}
		const environment = environmentOf(
			scoreFiles({
				'record.json': JSON.stringify(publicRecord),
				'trial-2.json': JSON.stringify({
					...sealedRunRecordFixtureForScore,
					trialIndex: 2,
				}),
			}),
		)
		const { outcome, exit } = await invoke(
			[
				'score',
				'--record',
				'record.json',
				'--record',
				'trial-2.json',
				'--contract',
				'contract.json',
				'--probe',
				'probe.json',
				'--preflight-verdict',
				'preflight-verdict.json',
				'--policy',
				'policy.json',
				'--corpus-digest',
				corpusDigestFixture,
			],
			environment,
		)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics[0]).toContain('--corpus-root')
	})

	it('a private-storage isolationManifestArtifact digest mismatch is a fault, exit 5', async () => {
		const environment = environmentOf(scoreFiles(), '', [], {
			'opaque:isolation-manifest-1': new TextEncoder().encode('wrong bytes'),
		})
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toMatch(
			/^eval-quality: digest-mismatch: SealedRunRecord\.isolationManifestArtifact: /,
		)
	})

	it('score refuses a policy file that repeats an object key, a fault with exit 5', async () => {
		// `policy` is read through the lexical scanner (AD-36), so the last value
		// no longer wins silently.
		const policy = JSON.stringify(scoringPolicyFixtureForScore)
		const repeated = policy.replace(/^\{/, '{"policyId":"shadowed",')
		expect(repeated).not.toBe(policy)
		const environment = environmentOf(
			scoreFiles({ 'policy.json': repeated }),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			'non-canonicalizable-value: ScoringPolicy: duplicate object key "policyId"',
		)
		expect(environment.out).toEqual([])
	})

	it('a record stamped one version below is a schema-version-mismatch fault naming the stamp, exit 5', async () => {
		const environment = environmentOf(
			scoreFiles({
				'record.json': JSON.stringify({
					...sealedRunRecordFixtureForScore,
					schemaVersion: SEALED_RUN_RECORD_SCHEMA_VERSION - 1,
				}),
			}),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: SealedRunRecord[trialIndex=${sealedRunRecordFixtureForScore.trialIndex}].schemaVersion: carries "schemaVersion" ${SEALED_RUN_RECORD_SCHEMA_VERSION - 1} where this build reads ${SEALED_RUN_RECORD_SCHEMA_VERSION}`,
		)
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
	})

	it('a contract stamped one version below is a schema-version-mismatch fault, exit 5', async () => {
		const stale = EVAL_CONTRACT_SCHEMA_VERSION - 1
		const environment = environmentOf(
			scoreFiles({
				'contract.json': JSON.stringify({
					...scoreContractFixture,
					schemaVersion: stale,
				}),
			}),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: EvalContract.schemaVersion: carries "schemaVersion" ${stale} where this build reads ${EVAL_CONTRACT_SCHEMA_VERSION}`,
		)
		expect(environment.out).toEqual([])
	})

	it.each([
		{
			name: 'an isolation manifest',
			file: 'isolation-manifest.json',
			fixture: isolationManifestFixtureForScore,
			path: 'IsolationManifest',
			version: ISOLATION_MANIFEST_SCHEMA_VERSION,
		},
		{
			name: 'an evaluator configuration',
			file: 'evaluator-configuration.json',
			fixture: evaluatorConfigurationFixture,
			path: 'EvaluatorConfiguration',
			version: EVALUATOR_CONFIGURATION_SCHEMA_VERSION,
		},
		{
			name: 'a scoring policy',
			file: 'policy.json',
			fixture: scoringPolicyFixtureForScore,
			path: 'ScoringPolicy',
			version: SCORING_POLICY_SCHEMA_VERSION,
		},
		{
			name: 'a preflight verdict',
			file: 'preflight-verdict.json',
			fixture: passingPreflightVerdictForScore,
			path: 'PreflightVerdict',
			version: PREFLIGHT_VERDICT_SCHEMA_VERSION,
		},
		{
			name: 'a private artifact manifest',
			file: 'private-manifest.json',
			fixture: privateArtifactManifestFixtureForScore,
			path: 'PrivateArtifactManifest',
			version: PRIVATE_ARTIFACT_MANIFEST_SCHEMA_VERSION,
		},
		{
			name: 'a probe',
			file: 'probe.json',
			fixture: scoreProbeFixture,
			path: `Probe[probeId=${scoreProbeFixture.probeId}]`,
			version: PROBE_SCHEMA_VERSION,
		},
	])(
		'$name stamped for another version is a schema-version-mismatch fault naming the stamp, exit 5',
		async ({ file, fixture, path, version }) => {
			// A stamp below 1 fails the schema, so at version 1 the stale stamp is a newer one.
			const stale = version === 1 ? version + 1 : version - 1
			const environment = environmentOf(
				scoreFiles({
					[file]: JSON.stringify({ ...fixture, schemaVersion: stale }),
				}),
				'',
				[],
				SCORE_CORPUS_FILES,
			)
			const { outcome, exit } = await invoke(
				[...SCORE_ARGV, '--private-manifest', 'private-manifest.json'],
				environment,
			)
			expect(outcome).toEqual({ kind: 'fault' })
			expect(exit).toBe(EXIT_FAULT)
			expect(environment.diagnostics[0]).toContain(
				`schema-version-mismatch: ${path}.schemaVersion: carries "schemaVersion" ${stale} where this build reads ${version}`,
			)
			expect(environment.out).toEqual([])
			expect(environment.writes).toEqual([])
		},
	)

	it('a version 7 record, whose observations name no body encoding, is a schema-version-mismatch fault naming 7 and 8, exit 5', async () => {
		const environment = environmentOf(
			scoreFiles({
				'record.json': JSON.stringify({
					...sealedRunRecordFixtureForScore,
					schemaVersion: 7,
					observations: sealedRunRecordFixtureForScore.observations.map(
						({ callInputs, ...rest }) => {
							const { bodyEncoding: _bodyEncoding, ...previousInputs } =
								callInputs
							return { ...rest, callInputs: previousInputs }
						},
					),
				}),
			}),
			'',
			[],
			SCORE_CORPUS_FILES,
		)
		const { outcome, exit } = await invoke(SCORE_ARGV, environment)
		expect(outcome).toEqual({ kind: 'fault' })
		expect(exit).toBe(EXIT_FAULT)
		expect(environment.diagnostics[0]).toContain(
			`schema-version-mismatch: SealedRunRecord[trialIndex=${sealedRunRecordFixtureForScore.trialIndex}].schemaVersion: carries "schemaVersion" 7 where this build reads 8`,
		)
		expect(environment.out).toEqual([])
	})

	it('calls the facade runScore exactly once, and no other orchestration call', async () => {
		const environment = environmentOf(scoreFiles(), '', [], SCORE_CORPUS_FILES)
		const facade = facadeOf()
		await invoke(SCORE_ARGV, environment, facade)
		expect(facade.runScore).toHaveBeenCalledTimes(1)
		expect(facade.compile).not.toHaveBeenCalled()
		expect(facade.seal).not.toHaveBeenCalled()
		expect(facade.preflightFromObservations).not.toHaveBeenCalled()
	})

	it('an unrecognized command is a usage error, never a silent seal', async () => {
		const environment = environmentOf()
		const { outcome, exit } = await invoke(['frobnicate'], environment)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
	})

	// The case above only proves `parseArguments`'s own `isCommand` gate
	// rejects an unrecognized string; it never reaches `runCommand`'s
	// dispatch at all. This one bypasses that gate the way a future
	// well-typed fifth `Command` member would (nothing rejects it earlier),
	// to prove the dispatch itself never falls through to `seal` -- the
	// exact failure mode a non-exhaustive ternary risks. `runCommand`'s
	// `switch (command)` has no case for it and no default, so this throws
	// rather than silently returning an artifact outcome; a real fifth
	// command reaching the same switch with a matching case would not.
	it('a command reaching runCommand outside the Command union never calls any facade method', async () => {
		const environment = environmentOf()
		const facade = facadeOf()
		const bypassed = {
			kind: 'run',
			command: 'frobnicate',
			inputs: {},
			out: null,
			runId: null,
			corpusDigest: null,
			designatedOracle: null,
			corpusRoot: null,
			strictInputs: true,
			strict: false,
		} as unknown as ParsedInvocation
		await expect(run(bypassed, environment, facade)).rejects.toThrow()
		expect(facade.compile).not.toHaveBeenCalled()
		expect(facade.seal).not.toHaveBeenCalled()
		expect(facade.preflightFromObservations).not.toHaveBeenCalled()
		expect(facade.runScore).not.toHaveBeenCalled()
	})
})

describe('run: score --designated-oracle', () => {
	/** A behavior listing two oracles, the record claiming the defect against O-002 alone. */
	const twoOracleFiles = (): Record<string, string> =>
		scoreFiles({
			'record.json': JSON.stringify(twoOracleSealedRunRecordFixtureForScore),
			'contract.json': JSON.stringify(twoOracleScoreContractFixture),
			'isolation-manifest.json': JSON.stringify(
				twoOracleIsolationManifestFixtureForScore,
			),
		})
	const scoreWith = async (
		extra: readonly string[],
		files: Record<string, string> = twoOracleFiles(),
	) => {
		const environment = environmentOf(files, '', [], SCORE_CORPUS_FILES)
		const facade = facadeOf()
		const result = await invoke(
			[...SCORE_ARGV, '--out', 'run-42', ...extra],
			environment,
			facade,
		)
		return { ...result, environment, facade }
	}
	const caughtOf = (environment: TestEnvironment): boolean | undefined => {
		const body = environment.writes[0]?.body
		if (body === undefined) return undefined
		const artifact = JSON.parse(body) as {
			reducedProbeOutcomes: { caught: boolean }[]
		}
		return artifact.reducedProbeOutcomes[0]?.caught
	}

	it('without the flag a two-oracle behavior designates none: the probe is not caught', async () => {
		const { environment, exit } = await scoreWith([])
		expect(exit).toBe(EXIT_OK)
		expect(caughtOf(environment)).toBe(false)
	})

	it('with a listed oracle the probe is caught and the exit is the verdict exit', async () => {
		const { environment, exit, outcome, facade } = await scoreWith([
			'--designated-oracle',
			'O-002',
		])
		expect(outcome).toMatchObject({ kind: 'verdict', verdict: 'PASS' })
		expect(exit).toBe(EXIT_OK)
		expect(caughtOf(environment)).toBe(true)
		expect(facade.runScore.mock.calls[0]?.[0]).toMatchObject({
			designatedOracleId: 'O-002',
		})
	})

	it('without the flag runScore receives no designatedOracleId key', async () => {
		const { facade } = await scoreWith([])
		expect(facade.runScore.mock.calls[0]?.[0]).not.toHaveProperty(
			'designatedOracleId',
		)
	})

	it('the same inputs with the same flag write byte-identical artifacts', async () => {
		const first = await scoreWith(['--designated-oracle=O-002'])
		const second = await scoreWith(['--designated-oracle=O-002'])
		expect(first.exit).toBe(EXIT_OK)
		expect(first.environment.writes).toHaveLength(1)
		expect(caughtOf(first.environment)).toBe(true)
		expect(first.environment.writes[0]?.body).toBe(
			second.environment.writes[0]?.body,
		)
	})

	it('an oracle the behavior does not list is a usage error naming the flag, the oracle, the behavior and what it lists', async () => {
		const { environment, exit, outcome } = await scoreWith([
			'--designated-oracle',
			'O-003',
		])
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			"eval-quality: usage: --designated-oracle O-003 is not listed by the probe's behavior B-001, which lists O-001, O-002",
		])
		expect(environment.writes).toEqual([])
		expect(environment.out).toEqual([])
	})

	it('a malformed oracle identifier is a usage error naming the flag, writing no artifact', async () => {
		const { environment, exit } = await scoreWith([
			'--designated-oracle',
			'oracle-two',
		])
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics[0]).toContain('--designated-oracle')
		expect(environment.diagnostics[0]).toContain('"oracle-two"')
		expect(environment.writes).toEqual([])
	})

	it('a refused identifier is shown with its control characters escaped and its backslashes as typed', async () => {
		const { environment, exit } = await scoreWith([
			'--designated-oracle',
			'O\\002\u007f',
		])
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --designated-oracle "O\\002\\u007f" is not an oracle identifier; expected O- followed by at least three digits',
		])
	})

	it('a value carrying whitespace is not an oracle identifier', async () => {
		const { environment, exit } = await scoreWith([
			'--designated-oracle',
			' O-002',
		])
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics[0]).toContain('is not an oracle identifier')
		expect(environment.writes).toEqual([])
	})

	it('help score lists the flag and its description', async () => {
		const scoped = environmentOf()
		await invoke(['help', 'score'], scoped)
		expect(scoped.out[0]).toContain('[--designated-oracle <O-id>]')
		expect(scoped.out[0]).toContain(
			'--designated-oracle <O-id>        the oracle this probe belongs to, for a behavior that lists several;',
		)
	})

	it('a repeated flag is a usage error naming the flag, calling no orchestration and writing no artifact', async () => {
		const { environment, exit, facade } = await scoreWith([
			'--designated-oracle',
			'O-002',
			'--designated-oracle',
			'O-002',
		])
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --designated-oracle given twice',
		])
		expect(facade.runScore).not.toHaveBeenCalled()
		expect(environment.writes).toEqual([])
	})

	it('names an oracle the contract does not declare', async () => {
		const undeclared = {
			...twoOracleScoreContractFixture,
			oracles: twoOracleScoreContractFixture.oracles.slice(0, 1),
		}
		const { environment, exit } = await scoreWith(
			['--designated-oracle', 'O-002'],
			{
				...twoOracleFiles(),
				'contract.json': JSON.stringify(undeclared),
			},
		)
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics[0]).toContain('declares no oracle O-002')
		expect(environment.writes).toEqual([])
	})
})

describe('run: score --oracle-scope', () => {
	/** B-001's probe on a contract whose B-002 step the record never observed. */
	const twoBehaviorFiles = (): Record<string, string> =>
		scoreFiles({
			'record.json': JSON.stringify(twoBehaviorSealedRunRecordFixtureForScore),
			'contract.json': JSON.stringify(twoBehaviorScoreContractFixture),
			'isolation-manifest.json': JSON.stringify(
				twoBehaviorIsolationManifestFixtureForScore,
			),
		})
	const scoreWith = async (
		extra: readonly string[],
		files: Record<string, string> = twoBehaviorFiles(),
	) => {
		const environment = environmentOf(files, '', [], SCORE_CORPUS_FILES)
		const facade = facadeOf()
		const result = await invoke(
			[...SCORE_ARGV, '--out', 'run-42', ...extra],
			environment,
			facade,
		)
		return { ...result, environment, facade }
	}
	const artifactOf = (environment: TestEnvironment) => {
		const body = environment.writes[0]?.body
		return body === undefined
			? undefined
			: (JSON.parse(body) as {
					productionVerdict: string
					oracleScope?: unknown
					strength: { comparable: boolean }
				})
	}

	it('without the flag the unobserved oracle resolves unreached: CONCERNS, non-comparable, no scope recorded', async () => {
		const { environment, exit, facade } = await scoreWith([])
		expect(exit).toBe(EXIT_OK)
		expect(artifactOf(environment)?.productionVerdict).toBe('CONCERNS')
		expect(artifactOf(environment)?.strength.comparable).toBe(false)
		expect(artifactOf(environment)).not.toHaveProperty('oracleScope')
		expect(facade.runScore.mock.calls[0]?.[0]).not.toHaveProperty('oracleScope')
	})

	it('--oracle-scope probe records the unobserved oracle out of scope and scores PASS, comparable', async () => {
		const { environment, exit, facade } = await scoreWith([
			'--oracle-scope',
			'probe',
		])
		expect(exit).toBe(EXIT_OK)
		expect(facade.runScore.mock.calls[0]?.[0]).toMatchObject({
			oracleScope: 'probe',
		})
		expect(artifactOf(environment)).toMatchObject({
			productionVerdict: 'PASS',
			strength: { comparable: true },
			oracleScope: {
				behaviorIds: ['B-001'],
				scoredOracleIds: ['O-001'],
				outOfScopeOracleIds: ['O-002'],
			},
		})
	})

	it('a probe scope that selects no declared oracle is a usage error, writing no artifact', async () => {
		const orphaned = {
			...scoreContractFixture,
			behaviors: scoreContractFixture.behaviors.map((behavior) => ({
				...behavior,
				oracles: ['O-009'],
			})),
		}
		const { environment, exit } = await scoreWith(['--oracle-scope=probe'], {
			...scoreFiles(),
			'contract.json': JSON.stringify(orphaned),
		})
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			"eval-quality: usage: --oracle-scope probe selects no oracle: the probe's behaviors B-001 list no oracle the contract declares",
		])
		expect(environment.writes).toEqual([])
	})

	it('an unknown scope is a usage error before any input is read', async () => {
		const { environment, exit, facade } = await scoreWith([
			'--oracle-scope',
			'everything',
		])
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --oracle-scope "everything" is not one of contract, probe',
		])
		expect(facade.runScore).not.toHaveBeenCalled()
	})

	it('help score lists the flag and its description', async () => {
		const scoped = environmentOf()
		await invoke(['help', 'score'], scoped)
		expect(scoped.out[0]).toContain('[--oracle-scope <contract|probe>]')
		expect(scoped.out[0]).toContain(
			'--oracle-scope <contract|probe>   the oracles the probe answers to: contract (default) scores every',
		)
	})
})

describe('run: score --scored-at', () => {
	const BEFORE_EXPIRY = '2026-11-19T11:00:00Z'
	const EXPIRES_AT = '2026-11-19T12:00:00Z'
	const AFTER_EXPIRY = '2026-11-19T13:00:00Z'

	type Gap = { readonly rule: string; readonly waiverId: string | null }
	type Artifact = {
		readonly productionVerdict: string
		readonly coverageGaps: readonly Gap[]
	}

	/** A clock that fails the case if read: the pinned instant must replace it. */
	const unreadClock = () => ({
		read: vi.fn(async () => {
			throw new Error(
				'the system clock was read although --scored-at was given',
			)
		}),
	})

	/** The fixture chain at a lowered floor, so its coverage gaps reach the verdict. */
	const filesWith = (
		waivers: Parameters<typeof waivedScoreFixtures>[0],
	): Record<string, string> => {
		const { contract, record, manifest } = waivedScoreFixtures(waivers)
		return scoreFiles({
			'record.json': JSON.stringify(record),
			'contract.json': JSON.stringify(contract),
			'isolation-manifest.json': JSON.stringify(manifest),
			'policy.json': JSON.stringify(loweredFloorPolicyForScore),
		})
	}

	const scoreWith = async (
		files: Record<string, string>,
		extra: readonly string[],
		clock: RunEnvironment['clock'] = fixedClock(),
	) => {
		const environment = {
			...environmentOf(files, '', [], SCORE_CORPUS_FILES),
			clock,
		}
		const facade = facadeOf()
		const result = await invoke([...SCORE_ARGV, ...extra], environment, facade)
		const body = environment.out[0]
		return {
			...result,
			environment,
			facade,
			body,
			artifact: body === undefined ? undefined : (JSON.parse(body) as Artifact),
		}
	}

	/** The unwaived chain's gap rules, read off the command's own artifact. */
	const gapRules = async (): Promise<readonly string[]> => {
		const { artifact } = await scoreWith(filesWith([]), [])
		const rules = artifact?.coverageGaps.map((gap) => gap.rule) ?? []
		expect(rules.length).toBeGreaterThan(0)
		return rules
	}

	it('before the waiver expires it applies: PASS, each gap carrying its waiver id, and the system clock unread', async () => {
		const rules = await gapRules()
		const waivers = waiversNaming(rules, EXPIRES_AT)
		const clock = unreadClock()
		const { artifact, exit, outcome } = await scoreWith(
			filesWith(waivers),
			['--scored-at', BEFORE_EXPIRY],
			clock,
		)
		expect(outcome).toMatchObject({ kind: 'verdict', verdict: 'PASS' })
		expect(exit).toBe(EXIT_OK)
		expect(artifact?.productionVerdict).toBe('PASS')
		expect(artifact?.coverageGaps).toEqual(
			rules.map((rule, index) =>
				expect.objectContaining({ rule, waiverId: waivers[index]?.id }),
			),
		)
		expect(clock.read).not.toHaveBeenCalled()
	})

	it('after the waiver expires it does not: CONCERNS, every waiverId null, and the system clock unread', async () => {
		const rules = await gapRules()
		const clock = unreadClock()
		const { artifact, exit, outcome } = await scoreWith(
			filesWith(waiversNaming(rules, EXPIRES_AT)),
			[`--scored-at=${AFTER_EXPIRY}`],
			clock,
		)
		expect(outcome).toMatchObject({ kind: 'verdict', verdict: 'CONCERNS' })
		expect(exit).toBe(EXIT_OK)
		expect(artifact?.productionVerdict).toBe('CONCERNS')
		expect(artifact?.coverageGaps.map((gap) => gap.waiverId)).toEqual(
			rules.map(() => null),
		)
		expect(clock.read).not.toHaveBeenCalled()
	})

	it('at the expiry instant itself the waiver has expired', async () => {
		const rules = await gapRules()
		const { artifact } = await scoreWith(
			filesWith(waiversNaming(rules, EXPIRES_AT)),
			['--scored-at', EXPIRES_AT],
			unreadClock(),
		)
		expect(artifact?.productionVerdict).toBe('CONCERNS')
	})

	it('compares the pinned instant with an expiry past the millisecond', async () => {
		const rules = await gapRules()
		const files = filesWith(waiversNaming(rules, '2026-11-19T12:00:00.000002Z'))
		const before = await scoreWith(
			files,
			['--scored-at', '2026-11-19T12:00:00.000001Z'],
			unreadClock(),
		)
		const after = await scoreWith(
			files,
			['--scored-at', '2026-11-19T12:00:00.000003Z'],
			unreadClock(),
		)
		expect(before.artifact?.productionVerdict).toBe('PASS')
		expect(after.artifact?.productionVerdict).toBe('CONCERNS')
	})

	it('absent, the environment clock supplies the instant and is read once', async () => {
		const rules = await gapRules()
		const files = filesWith(waiversNaming(rules, EXPIRES_AT))
		const before = { read: vi.fn(async () => ({ now: BEFORE_EXPIRY })) }
		const after = { read: vi.fn(async () => ({ now: AFTER_EXPIRY })) }
		const early = await scoreWith(files, [], before)
		const late = await scoreWith(files, [], after)
		expect(early.artifact?.productionVerdict).toBe('PASS')
		expect(late.artifact?.productionVerdict).toBe('CONCERNS')
		expect(before.read).toHaveBeenCalledTimes(1)
		expect(after.read).toHaveBeenCalledTimes(1)
		expect(early.facade.runScore.mock.calls[0]?.[0].clock).toBe(before)
	})

	it('the instant leaves no trace in the artifact: one pinned instant gives byte-identical artifacts whatever the system clock says', async () => {
		const rules = await gapRules()
		const files = filesWith(waiversNaming(rules, EXPIRES_AT))
		const first = await scoreWith(files, ['--scored-at', BEFORE_EXPIRY], {
			read: vi.fn(async () => ({ now: '2020-01-01T00:00:00Z' })),
		})
		const second = await scoreWith(files, ['--scored-at', BEFORE_EXPIRY], {
			read: vi.fn(async () => ({ now: '2099-01-01T00:00:00Z' })),
		})
		expect(first.body).toBeDefined()
		expect(first.body).toBe(second.body)
		expect(first.body).not.toContain(BEFORE_EXPIRY)
	})

	it('a malformed instant exits 64 naming the flag, reading no input and calling no orchestration', async () => {
		const clock = unreadClock()
		const { environment, exit, outcome, facade } = await scoreWith(
			scoreFiles(),
			['--scored-at', '2026-11-19T12:00:00+01:00'],
			clock,
		)
		expect(outcome).toEqual({ kind: 'usage-error' })
		expect(exit).toBe(EXIT_USAGE)
		expect(environment.diagnostics).toEqual([
			'eval-quality: usage: --scored-at "2026-11-19T12:00:00+01:00" is not an RFC 3339 UTC timestamp, such as 2026-11-19T12:00:00Z',
		])
		expect(environment.reads).toEqual([])
		expect(environment.out).toEqual([])
		expect(environment.writes).toEqual([])
		expect(facade.runScore).not.toHaveBeenCalled()
		expect(clock.read).not.toHaveBeenCalled()
	})

	it('help score lists the flag and its description', async () => {
		const scoped = environmentOf()
		await invoke(['help', 'score'], scoped)
		expect(scoped.out[0]).toContain('[--scored-at <timestamp>]')
		expect(scoped.out[0]).toContain(
			"--scored-at <timestamp>           the RFC 3339 UTC instant a contract waiver's expiresAt is tested",
		)
	})
})
