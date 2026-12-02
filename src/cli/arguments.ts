/**
 * The command line, parsed. Pure and synchronous over an `argv` array: no
 * filesystem, no `process`, no environment, no prompt and no terminal check,
 * because every command is non-interactive. Paths are carried through exactly
 * as given and resolved by the caller.
 */
import { isScoringInstant } from '../adapters/fixed-clock-adapter.ts'
import { displayToken } from '../application/display-token.ts'

export type Command =
	| 'compile'
	| 'seal'
	| 'preflight'
	| 'score'
	| 'aggregate-strength'

/** Thirteen input flags across five commands. Closed, so a usage error can name the flag set. */
export type InputKey =
	| 'in'
	| 'contract'
	| 'probes'
	| 'observations'
	| 'record'
	| 'isolation-manifest'
	| 'evaluator-configuration'
	| 'probe'
	| 'preflight-verdict'
	| 'policy'
	| 'private-manifest'
	| 'evidence'
	| 'floors'

/** The input flags that may repeat, each occurrence one more input of the same kind. */
export type RepeatableInputKey = 'record' | 'evidence'

const REPEATABLE_INPUT_KEYS: ReadonlySet<InputKey> = new Set([
	'record',
	'evidence',
])

export type ParsedInputs = Readonly<{
	[K in InputKey]?: K extends RepeatableInputKey ? readonly string[] : string
}>

export type ParsedInvocation =
	| { readonly kind: 'help'; readonly command: Command | null }
	| { readonly kind: 'version' }
	| { readonly kind: 'usage-error'; readonly message: string }
	| {
			readonly kind: 'run'
			readonly command: Command
			readonly inputs: ParsedInputs
			readonly out: string | null
			readonly runId: string | null
			/** `score`'s AD-11 caller-attested scoring-version input; `null` for every other command. */
			readonly corpusDigest: string | null
			/** `score`'s optional designated oracle, the oracle the probe belongs to; `null` when absent and for every other command. */
			readonly designatedOracle: string | null
			/** `score`'s optional oracle scope, `contract` or `probe`; `null` when absent and for every other command. */
			readonly oracleScope: 'contract' | 'probe' | null
			/** `score`'s optional corpus-port root; `null` for every other command, and legal for `score` too when no private reference needs resolving. */
			readonly corpusRoot: string | null
			/** `score`'s optional scoring instant, an `Rfc3339Utc` timestamp; `null` when absent, where the system clock answers, and for every other command. */
			readonly scoredAt: string | null
			readonly strictInputs: boolean
			readonly strict: boolean
	  }

export const COMMANDS: readonly Command[] = [
	'compile',
	'seal',
	'preflight',
	'score',
	'aggregate-strength',
]

/** The input flags each command takes, and which of them it requires. */
const INPUT_KEYS: Readonly<Record<Command, readonly InputKey[]>> = {
	compile: ['in'],
	seal: ['in'],
	preflight: ['contract', 'probes', 'observations'],
	score: [
		'record',
		'isolation-manifest',
		'evaluator-configuration',
		'contract',
		'probe',
		'preflight-verdict',
		'policy',
		'private-manifest',
	],
	'aggregate-strength': ['evidence', 'floors', 'policy'],
}

/**
 * Keys whose absence is legal even though the command declares them: `in`
 * falls back to stdin, and `score`'s three name artifacts that are genuinely
 * optional at the domain level (AD-16's absent isolation manifest, an absent
 * evaluator configuration, and an optional private-manifest no stage row
 * requires).
 */
const OPTIONAL_INPUT_KEYS: ReadonlySet<InputKey> = new Set([
	'in',
	'isolation-manifest',
	'evaluator-configuration',
	'private-manifest',
])

/** `--strict-inputs` is AD-4's compile mode; `preflight` and `score` have no compile step. */
const TAKES_STRICT_INPUTS: Readonly<Record<Command, boolean>> = {
	compile: true,
	seal: true,
	preflight: false,
	score: false,
	'aggregate-strength': false,
}

/** `--run-id` names the run a verdict is minted for, which only `preflight` does: `score` reads its run identifier off `--record` instead. */
const TAKES_RUN_ID: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: true,
	score: false,
	'aggregate-strength': false,
}

/** `--corpus-digest` supplies `score`'s one caller-attested scoring-version input with no artifact source; required whenever it applies, the same posture `--run-id` takes for `preflight`. */
const TAKES_CORPUS_DIGEST: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: false,
	score: true,
	'aggregate-strength': false,
}

/** `--corpus-root` names the directory `score`'s corpus-port adapter resolves a private reference under; always optional at this layer, since whether one is actually needed depends on the artifacts' own content, not the argument grammar. */
const TAKES_CORPUS_ROOT: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: false,
	score: true,
	'aggregate-strength': false,
}

/** `--designated-oracle` names the oracle `score` pairs the probe with, for a behavior that lists several; whether the oracle is legal depends on the contract and probe, which the argument grammar never sees. */
const TAKES_DESIGNATED_ORACLE: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: false,
	score: true,
	'aggregate-strength': false,
}

/** `--oracle-scope` names which oracles `score` holds the probe to; whether `probe` selects any depends on the contract and probe, which the argument grammar never sees. */
const TAKES_ORACLE_SCOPE: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: false,
	score: true,
	'aggregate-strength': false,
}

const ORACLE_SCOPE_VALUES = ['contract', 'probe'] as const

/** `--scored-at` pins the instant `score` tests a contract waiver's `expiresAt` against; absent, the system clock answers. */
const TAKES_SCORED_AT: Readonly<Record<Command, boolean>> = {
	compile: false,
	seal: false,
	preflight: false,
	score: true,
	'aggregate-strength': false,
}

const STDIN = '-'

const isRepeatable = (key: InputKey): key is RepeatableInputKey =>
	REPEATABLE_INPUT_KEYS.has(key)

const isCommand = (token: string): token is Command =>
	(COMMANDS as readonly string[]).includes(token)

const usageError = (message: string): ParsedInvocation => ({
	kind: 'usage-error',
	message,
})

/** `--flag=value`, split on the first `=` so a value may contain one. */
function splitFlag(token: string): { flag: string; inline: string | null } {
	const equals = token.indexOf('=')
	if (equals === -1) return { flag: token, inline: null }
	return { flag: token.slice(0, equals), inline: token.slice(equals + 1) }
}

export function parseArguments(argv: readonly string[]): ParsedInvocation {
	const first = argv[0]
	if (first === undefined) {
		return usageError(
			`no command given; expected one of ${COMMANDS.join(', ')}`,
		)
	}
	if (first === '--help' || first === '-h' || first === 'help') {
		const target = argv[1]
		if (target === undefined) return { kind: 'help', command: null }
		if (isCommand(target)) return { kind: 'help', command: target }
		return usageError(
			`unknown command "${displayToken(target)}"; expected one of ${COMMANDS.join(', ')}`,
		)
	}
	if (first === '--version' || first === '-V') return { kind: 'version' }
	if (!isCommand(first)) {
		return usageError(
			`unknown command "${displayToken(first)}"; expected one of ${COMMANDS.join(', ')}`,
		)
	}
	return parseCommand(first, argv.slice(1))
}

function parseCommand(
	command: Command,
	rest: readonly string[],
): ParsedInvocation {
	const valueFlags = new Map<
		string,
		| InputKey
		| 'out'
		| 'run-id'
		| 'corpus-digest'
		| 'corpus-root'
		| 'designated-oracle'
		| 'oracle-scope'
		| 'scored-at'
	>()
	for (const key of INPUT_KEYS[command]) valueFlags.set(`--${key}`, key)
	valueFlags.set('--out', 'out')
	if (TAKES_RUN_ID[command]) valueFlags.set('--run-id', 'run-id')
	if (TAKES_CORPUS_DIGEST[command]) {
		valueFlags.set('--corpus-digest', 'corpus-digest')
	}
	if (TAKES_CORPUS_ROOT[command]) valueFlags.set('--corpus-root', 'corpus-root')
	if (TAKES_DESIGNATED_ORACLE[command]) {
		valueFlags.set('--designated-oracle', 'designated-oracle')
	}
	if (TAKES_ORACLE_SCOPE[command]) {
		valueFlags.set('--oracle-scope', 'oracle-scope')
	}
	if (TAKES_SCORED_AT[command]) valueFlags.set('--scored-at', 'scored-at')

	const inputs: Partial<Record<Exclude<InputKey, RepeatableInputKey>, string>> =
		{}
	const repeated: Record<RepeatableInputKey, string[]> = {
		record: [],
		evidence: [],
	}
	const seen = new Map<string, string>()
	let out: string | null = null
	let runId: string | null = null
	let corpusDigest: string | null = null
	let corpusRoot: string | null = null
	let designatedOracle: string | null = null
	let oracleScope: string | null = null
	let scoredAt: string | null = null
	let strictInputs = true
	let strict = false

	const takeValue = (
		flag: string,
		inline: string | null,
		index: number,
	): { value: string; next: number } | ParsedInvocation => {
		if (inline !== null) {
			if (inline === '') return usageError(`${flag} was given an empty value`)
			return { value: inline, next: index + 1 }
		}
		const value = rest[index + 1]
		if (value === undefined) return usageError(`${flag} requires a value`)
		if (value === '') return usageError(`${flag} was given an empty value`)
		// A flag-shaped token is the next flag, so the space form treats it as a
		// missing value. Bare `-` stays legal because it names stdin, and a path
		// beginning with `-` is what the equals form is for.
		if (value.length > 1 && value.startsWith('-')) {
			return usageError(
				`${flag} requires a value, but the next token is "${displayToken(value)}"; use ${flag}=${displayToken(value)} for a value that begins with "-"`,
			)
		}
		return { value, next: index + 2 }
	}

	for (let index = 0; index < rest.length; ) {
		const token = rest[index] as string
		if (token === '--') {
			const positional = rest[index + 1]
			if (positional === undefined) break
			return usageError(
				`${command} takes no positional argument, but got "${displayToken(positional)}"`,
			)
		}
		if (token === '--help' || token === '-h') {
			return { kind: 'help', command }
		}
		const { flag, inline } = splitFlag(token)
		const target = valueFlags.get(flag)
		if (target !== undefined) {
			const taken = takeValue(flag, inline, index)
			if ('kind' in taken) return taken
			if (target === 'record' || target === 'evidence') {
				repeated[target].push(taken.value)
				index = taken.next
				continue
			}
			// Unlike the path flags, a repeat is refused even when both values
			// agree: one probe has one designated oracle, and a second mention is
			// a script that assembled the flag twice.
			if (target === 'designated-oracle' && designatedOracle !== null) {
				return usageError(`${flag} given twice`)
			}
			const previous = seen.get(flag)
			if (previous !== undefined && previous !== taken.value) {
				return usageError(
					`${flag} given twice with different values, "${displayToken(previous)}" and "${displayToken(taken.value)}"`,
				)
			}
			seen.set(flag, taken.value)
			if (target === 'out') out = taken.value
			else if (target === 'run-id') runId = taken.value
			else if (target === 'corpus-digest') corpusDigest = taken.value
			else if (target === 'corpus-root') corpusRoot = taken.value
			else if (target === 'designated-oracle') designatedOracle = taken.value
			else if (target === 'oracle-scope') oracleScope = taken.value
			else if (target === 'scored-at') scoredAt = taken.value
			else inputs[target] = taken.value
			index = taken.next
			continue
		}
		if (inline !== null) {
			return usageError(
				`unknown flag "${displayToken(flag)}" in "${displayToken(token)}"`,
			)
		}
		if (flag === '--strict') {
			strict = true
			index += 1
			continue
		}
		if (TAKES_STRICT_INPUTS[command] && flag === '--strict-inputs') {
			strictInputs = true
			index += 1
			continue
		}
		if (TAKES_STRICT_INPUTS[command] && flag === '--no-strict-inputs') {
			strictInputs = false
			index += 1
			continue
		}
		return usageError(`unknown flag "${displayToken(token)}" for ${command}`)
	}

	const missing = INPUT_KEYS[command]
		.filter(
			(key) =>
				!OPTIONAL_INPUT_KEYS.has(key) &&
				(isRepeatable(key)
					? repeated[key].length === 0
					: inputs[key] === undefined),
		)
		.map((key) => `--${key}`)
	if (TAKES_RUN_ID[command] && runId === null) missing.push('--run-id')
	if (TAKES_CORPUS_DIGEST[command] && corpusDigest === null) {
		missing.push('--corpus-digest')
	}
	// `PreflightVerdict.runId` is `z.string().min(1)`, which a run of spaces
	// satisfies. It then renders as blank in every diagnostic line and names
	// nothing a reader can correlate, so the argument surface refuses it here
	// rather than the schema refusing what it declares legal.
	if (runId !== null && runId.trim() === '') {
		return usageError('--run-id must contain a non-whitespace character')
	}
	if (missing.length > 0) {
		return usageError(`${command} requires ${missing.join(', ')}`)
	}
	const isOracleScope = (
		value: string,
	): value is (typeof ORACLE_SCOPE_VALUES)[number] =>
		(ORACLE_SCOPE_VALUES as readonly string[]).includes(value)
	if (oracleScope !== null && !isOracleScope(oracleScope)) {
		return usageError(
			`--oracle-scope "${displayToken(oracleScope)}" is not one of ${ORACLE_SCOPE_VALUES.join(', ')}`,
		)
	}
	// Checked by the rule the clock response itself is parsed with, so a value
	// the fixed clock would refuse exits as a usage error naming the flag,
	// before any input is read.
	if (scoredAt !== null && !isScoringInstant(scoredAt)) {
		return usageError(
			`--scored-at "${displayToken(scoredAt)}" is not an RFC 3339 UTC timestamp, such as 2026-11-19T12:00:00Z`,
		)
	}

	// One stdin cannot serve two readers, so at most one input may be `-`.
	const fromStdin = INPUT_KEYS[command].flatMap((key) => {
		if (isRepeatable(key)) {
			return repeated[key].filter((value) => value === STDIN).map(() => key)
		}
		return inputs[key] === STDIN ? [key] : []
	})
	if (fromStdin.length > 1) {
		const flags = fromStdin.map((key) => `--${key}`)
		const named =
			flags.length === 2
				? `${flags.join(' and ')} both name`
				: `${flags.join(', ')} all name`
		return usageError(`only one input may read stdin, but ${named} "-"`)
	}

	return {
		kind: 'run',
		command,
		inputs: {
			...inputs,
			...Object.fromEntries(
				(Object.keys(repeated) as RepeatableInputKey[])
					.filter((key) => repeated[key].length > 0)
					.map((key) => [key, [...repeated[key]]]),
			),
		},
		out,
		runId,
		corpusDigest,
		designatedOracle,
		oracleScope:
			oracleScope !== null && isOracleScope(oracleScope) ? oracleScope : null,
		corpusRoot,
		scoredAt,
		strictInputs,
		strict,
	}
}
