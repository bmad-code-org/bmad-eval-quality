/**
 * AC 17, cases 1 through 30: the argv parser of AC 9. Every case is a pure
 * call over a string array. Cases 24 and 25 read the module source from disk
 * to pin the two things the parser must never contain.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { displayToken } from '../../src/application/display-token.ts'
import type { ParsedInvocation } from '../../src/cli/arguments.ts'
import { COMMANDS, parseArguments } from '../../src/cli/arguments.ts'

type RunInvocation = Extract<ParsedInvocation, { kind: 'run' }>
type UsageError = Extract<ParsedInvocation, { kind: 'usage-error' }>

/** The four flags `preflight` requires, in the order the grammar lists them. */
const PREFLIGHT_INPUTS = [
	'--contract',
	'contract.json',
	'--probes',
	'probes.json',
	'--observations',
	'observations.json',
	'--run-id',
	'R-1',
]

function parseRun(argv: readonly string[]): RunInvocation {
	const parsed = parseArguments(argv)
	if (parsed.kind !== 'run') {
		throw new Error(`expected a run invocation, got "${parsed.kind}"`)
	}
	return parsed
}

function parseUsageError(argv: readonly string[]): UsageError {
	const parsed = parseArguments(argv)
	if (parsed.kind !== 'usage-error') {
		throw new Error(`expected a usage error, got "${parsed.kind}"`)
	}
	return parsed
}

describe('cli arguments: the three accepts (cases 1-3)', () => {
	it('case 1: compile accepts every flag it takes', () => {
		expect(
			parseArguments([
				'compile',
				'--in',
				'contract.json',
				'--out',
				'artifacts/',
				'--strict-inputs',
				'--strict',
			]),
		).toEqual({
			kind: 'run',
			command: 'compile',
			inputs: { in: 'contract.json' },
			out: 'artifacts/',
			runId: null,
			corpusDigest: null,
			designatedOracle: null,
			oracleScope: null,
			corpusRoot: null,
			scoredAt: null,
			strictInputs: true,
			strict: true,
		})
	})

	it('case 2: seal accepts every flag it takes', () => {
		expect(
			parseArguments([
				'seal',
				'--in',
				'compiled.json',
				'--out',
				'artifacts/sealed.json',
				'--strict-inputs',
				'--strict',
			]),
		).toEqual({
			kind: 'run',
			command: 'seal',
			inputs: { in: 'compiled.json' },
			out: 'artifacts/sealed.json',
			runId: null,
			corpusDigest: null,
			designatedOracle: null,
			oracleScope: null,
			corpusRoot: null,
			scoredAt: null,
			strictInputs: true,
			strict: true,
		})
	})

	it('case 3: preflight accepts every flag it takes', () => {
		expect(
			parseArguments([
				'preflight',
				...PREFLIGHT_INPUTS,
				'--out',
				'artifacts/',
				'--strict',
			]),
		).toEqual({
			kind: 'run',
			command: 'preflight',
			inputs: {
				contract: 'contract.json',
				probes: 'probes.json',
				observations: 'observations.json',
			},
			out: 'artifacts/',
			runId: 'R-1',
			corpusDigest: null,
			designatedOracle: null,
			oracleScope: null,
			corpusRoot: null,
			scoredAt: null,
			strictInputs: true,
			strict: true,
		})
	})
})

describe('cli arguments: the four defaults (cases 4-7)', () => {
	it('case 4: an absent input key means stdin, so a bare compile carries no inputs', () => {
		const parsed = parseRun(['compile'])
		expect(parsed.inputs).toEqual({})
		expect(parsed.inputs.in).toBeUndefined()
	})

	it('case 5: no --out means stdout, spelled as a null out', () => {
		expect(parseRun(['compile', '--in', 'contract.json']).out).toBeNull()
		expect(parseRun(['seal']).out).toBeNull()
		expect(parseRun(['preflight', ...PREFLIGHT_INPUTS]).out).toBeNull()
	})

	it('case 6: --strict-inputs is on by default on every command', () => {
		expect(parseRun(['compile']).strictInputs).toBe(true)
		expect(parseRun(['seal']).strictInputs).toBe(true)
		expect(parseRun(['preflight', ...PREFLIGHT_INPUTS]).strictInputs).toBe(true)
	})

	it('case 7: --strict is off by default on every command', () => {
		expect(parseRun(['compile']).strict).toBe(false)
		expect(parseRun(['seal']).strict).toBe(false)
		expect(parseRun(['preflight', ...PREFLIGHT_INPUTS]).strict).toBe(false)
	})
})

describe('cli arguments: --strict on all three commands (cases 8-10)', () => {
	it('case 8: compile --strict', () => {
		expect(parseRun(['compile', '--strict']).strict).toBe(true)
	})

	it('case 9: seal --strict', () => {
		expect(parseRun(['seal', '--strict']).strict).toBe(true)
	})

	it('case 10: preflight --strict', () => {
		expect(
			parseRun(['preflight', ...PREFLIGHT_INPUTS, '--strict']).strict,
		).toBe(true)
	})
})

describe('cli arguments: the input mode (cases 11-12)', () => {
	it('case 11: --no-strict-inputs turns the compile mode off and --strict-inputs turns it on', () => {
		expect(parseRun(['compile', '--no-strict-inputs']).strictInputs).toBe(false)
		expect(parseRun(['compile', '--strict-inputs']).strictInputs).toBe(true)
		expect(parseRun(['seal', '--no-strict-inputs']).strictInputs).toBe(false)
		expect(parseRun(['seal', '--strict-inputs']).strictInputs).toBe(true)
	})

	it('case 12: the last input-mode flag wins in both orders', () => {
		expect(
			parseRun(['compile', '--strict-inputs', '--no-strict-inputs'])
				.strictInputs,
		).toBe(false)
		expect(
			parseRun(['compile', '--no-strict-inputs', '--strict-inputs'])
				.strictInputs,
		).toBe(true)
	})
})

describe('cli arguments: stdin (cases 13-15)', () => {
	it('case 13: --in - names stdin explicitly and is carried through as "-"', () => {
		expect(parseRun(['compile', '--in', '-']).inputs).toEqual({ in: '-' })
	})

	it('case 14: one input may be "-" while the others name paths', () => {
		const parsed = parseRun([
			'preflight',
			'--contract',
			'-',
			'--probes',
			'probes.json',
			'--observations',
			'observations.json',
			'--run-id',
			'R-1',
		])
		expect(parsed.inputs).toEqual({
			contract: '-',
			probes: 'probes.json',
			observations: 'observations.json',
		})
	})

	it('case 15: two inputs naming "-" collide, and the message names both flags', () => {
		const { message } = parseUsageError([
			'preflight',
			'--contract',
			'-',
			'--probes',
			'-',
			'--observations',
			'observations.json',
			'--run-id',
			'R-1',
		])
		expect(message).toContain('--contract')
		expect(message).toContain('--probes')
		expect(message).toContain('stdin')
	})
})

describe('cli arguments: equals form and the -- terminator (cases 16-17)', () => {
	it('case 16: --in=-name.json expresses a path beginning with a dash', () => {
		expect(parseRun(['compile', '--in=-name.json']).inputs).toEqual({
			in: '-name.json',
		})
	})

	it('case 17: a positional after -- is a usage error naming that token', () => {
		const { message } = parseUsageError(['compile', '--', 'contract.json'])
		expect(message).toContain('contract.json')
		expect(message).toContain('compile')
	})
})

describe('cli arguments: the six usage-error shapes (cases 18-23)', () => {
	it('case 18: an unknown flag, in both the bare and the equals spelling', () => {
		expect(parseUsageError(['compile', '--nope']).message).toContain('--nope')
		expect(parseUsageError(['compile', '--nope=x']).message).toContain('--nope')
	})

	it('case 19: a flag missing its value', () => {
		const { message } = parseUsageError(['compile', '--in'])
		expect(message).toContain('--in')
		expect(message).toContain('value')
	})

	it('case 20: a single-value flag repeated with two different values names both', () => {
		const { message } = parseUsageError([
			'compile',
			'--in',
			'first.json',
			'--in',
			'second.json',
		])
		expect(message).toContain('--in')
		expect(message).toContain('first.json')
		expect(message).toContain('second.json')
	})

	it('case 21: a missing required preflight input names the flag that is absent', () => {
		const { message } = parseUsageError([
			'preflight',
			'--contract',
			'contract.json',
			'--probes',
			'probes.json',
			'--run-id',
			'R-1',
		])
		expect(message).toContain('--observations')
		expect(message).toContain('preflight')
	})

	// The expected list is derived from `COMMANDS`, so a command added there
	// without reaching the usage message fails these two.
	it('case 22: an unknown command names the token and the three commands', () => {
		const { message } = parseUsageError(['compilee'])
		expect(message).toContain('compilee')
		expect(message).toContain(COMMANDS.join(', '))
	})

	it('case 23: an empty argv names the three commands it expected', () => {
		const { message } = parseUsageError([])
		expect(message).toContain(COMMANDS.join(', '))
	})
})

describe('cli arguments: a typed token stays on one diagnostic line', () => {
	it('displayToken escapes C0 and C1 controls, DEL, the Unicode line separators and the bidirectional controls, and leaves everything else as typed', () => {
		expect(displayToken('a\nb\rc\td')).toBe('a\\nb\\rc\\td')
		expect(displayToken('a\u2028b\u2029c')).toBe('a\\u2028b\\u2029c')
		expect(displayToken('\u0000\u001b[31m\u007f\u009b')).toBe(
			'\\u0000\\u001b[31m\\u007f\\u009b',
		)
		expect(displayToken('C:\\runs\\"quoted" é 日本 🙂')).toBe(
			'C:\\runs\\"quoted" é 日本 🙂',
		)
		expect(displayToken('')).toBe('')
	})

	it('displayToken escapes exactly the code points on each side of every boundary it draws', () => {
		const named: Readonly<Record<number, string>> = {
			9: '\\t',
			10: '\\n',
			13: '\\r',
		}
		const escaped = [
			0x00, 0x09, 0x0a, 0x0d, 0x1f, 0x7f, 0x80, 0x9f, 0x061c, 0x200e, 0x200f,
			0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069,
		]
		const verbatim = [
			0x20, 0x7e, 0xa0, 0x061b, 0x061d, 0x200d, 0x2010, 0x2027, 0x202f, 0x2065,
			0x206a, 0x1f642,
		]
		for (const code of escaped) {
			const character = String.fromCodePoint(code)
			const expected = named[code] ?? `\\u${code.toString(16).padStart(4, '0')}`
			expect(displayToken(character), code.toString(16)).toBe(expected)
		}
		for (const code of verbatim) {
			const character = String.fromCodePoint(code)
			expect(displayToken(character), code.toString(16)).toBe(character)
		}
	})

	it('displayToken leaves its own output unchanged, for every code point in the planes it escapes in', () => {
		let all = ''
		for (let code = 0; code <= 0x2100; code += 1) {
			if (code < 0xd800 || code > 0xdfff) all += String.fromCodePoint(code)
		}
		const once = displayToken(all)
		expect(displayToken(once)).toBe(once)
		expect(once).not.toBe(all)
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
		'--corpus-digest',
		'sha256:0000000000000000000000000000000000000000000000000000000000000001',
	]

	it.each([
		[
			'an unknown command',
			['comp\nile'],
			'unknown command "comp\\nile"; expected one of compile, seal, preflight, score, aggregate-strength',
		],
		[
			'an unknown help target',
			['help', 'x\r'],
			'unknown command "x\\r"; expected one of compile, seal, preflight, score, aggregate-strength',
		],
		[
			'a flag-shaped next token',
			['compile', '--in', '-invalid\n'],
			'--in requires a value, but the next token is "-invalid\\n"; use --in=-invalid\\n for a value that begins with "-"',
		],
		[
			'a positional after --',
			['compile', '--', 'x\n'],
			'compile takes no positional argument, but got "x\\n"',
		],
		[
			'two different values',
			[
				...SCORE_ARGV,
				'--scored-at',
				'2026-11-19T12:00:00Z',
				'--scored-at',
				'2026-11-19T12:00:01Z\n',
			],
			'--scored-at given twice with different values, "2026-11-19T12:00:00Z" and "2026-11-19T12:00:01Z\\n"',
		],
		[
			'an unknown flag in the equals form',
			['compile', '--x\u001b=1'],
			'unknown flag "--x\\u001b" in "--x\\u001b=1"',
		],
		[
			'an unknown flag',
			['compile', '--x\n'],
			'unknown flag "--x\\n" for compile',
		],
		[
			'a refused --scored-at',
			[...SCORE_ARGV, '--scored-at', 'now\n'],
			'--scored-at "now\\n" is not an RFC 3339 UTC timestamp, such as 2026-11-19T12:00:00Z',
		],
	] as const)('%s', (_label, argv, message) => {
		const parsed = parseUsageError(argv)
		expect(parsed.message).toBe(message)
		// Nothing left for `displayToken` to escape: the message holds no control character.
		expect(displayToken(parsed.message)).toBe(parsed.message)
	})
})

describe('cli arguments: source scans (cases 24-25)', () => {
	const source = readFileSync(
		new URL('../../src/cli/arguments.ts', import.meta.url),
		'utf8',
	)

	it('case 24: the parser source carries no isTTY, because every command is non-interactive', () => {
		expect(source).not.toContain('isTTY')
	})

	it('case 25: the parser source carries no node:fs and no node:path, so paths stay unresolved strings', () => {
		expect(source).not.toContain('node:fs')
		expect(source).not.toContain('node:path')
	})
})

describe('cli arguments: help and version (cases 26-28)', () => {
	it('case 26: help with no command, in all three spellings', () => {
		expect(parseArguments(['--help'])).toEqual({ kind: 'help', command: null })
		expect(parseArguments(['-h'])).toEqual({ kind: 'help', command: null })
		expect(parseArguments(['help'])).toEqual({ kind: 'help', command: null })
	})

	it('case 27: help with a command, as a help target and as a flag on the command', () => {
		expect(parseArguments(['help', 'compile'])).toEqual({
			kind: 'help',
			command: 'compile',
		})
		expect(parseArguments(['seal', '--help'])).toEqual({
			kind: 'help',
			command: 'seal',
		})
		// Help wins over the missing required inputs `preflight` would otherwise
		// reject, so `--help` is reachable from a wrong command line.
		expect(parseArguments(['preflight', '-h'])).toEqual({
			kind: 'help',
			command: 'preflight',
		})
	})

	it('case 28: --version and -V', () => {
		expect(parseArguments(['--version'])).toEqual({ kind: 'version' })
		expect(parseArguments(['-V'])).toEqual({ kind: 'version' })
	})
})

describe('cli arguments: values carried through unresolved (cases 29-30)', () => {
	it('case 29: --out is carried through exactly as given', () => {
		const target = '../artifacts/./nested/out.json'
		expect(parseRun(['compile', '--out', target]).out).toBe(target)
		expect(parseRun(['compile', `--out=${target}`]).out).toBe(target)
	})

	it('case 30: --run-id is carried through exactly as given', () => {
		const runId = 'RUN 2026-08-28/attempt.2'
		expect(
			parseRun([
				'preflight',
				'--contract',
				'contract.json',
				'--probes',
				'probes.json',
				'--observations',
				'observations.json',
				'--run-id',
				runId,
			]).runId,
		).toBe(runId)
	})
})

/** `score`'s five required flags, in the order the grammar lists them. */
const SCORE_REQUIRED = [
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
	'sha256:0000000000000000000000000000000000000000000000000000000000000001',
]

describe('cli arguments: score (Story 8.4)', () => {
	it('accepts every flag it takes, required and optional alike', () => {
		expect(
			parseArguments([
				'score',
				...SCORE_REQUIRED,
				'--isolation-manifest',
				'manifest.json',
				'--evaluator-configuration',
				'configuration.json',
				'--private-manifest',
				'private-manifest.json',
				'--corpus-root',
				'/corpus',
				'--designated-oracle',
				'O-002',
				'--oracle-scope',
				'probe',
				'--scored-at',
				'2026-11-19T12:00:00Z',
				'--out',
				'artifacts/',
				'--strict',
			]),
		).toEqual({
			kind: 'run',
			command: 'score',
			inputs: {
				record: ['record.json'],
				contract: 'contract.json',
				probe: 'probe.json',
				'preflight-verdict': 'preflight-verdict.json',
				policy: 'policy.json',
				'isolation-manifest': 'manifest.json',
				'evaluator-configuration': 'configuration.json',
				'private-manifest': 'private-manifest.json',
			},
			out: 'artifacts/',
			runId: null,
			corpusDigest:
				'sha256:0000000000000000000000000000000000000000000000000000000000000001',
			designatedOracle: 'O-002',
			oracleScope: 'probe',
			corpusRoot: '/corpus',
			scoredAt: '2026-11-19T12:00:00Z',
			strictInputs: true,
			strict: true,
		})
	})

	it('--designated-oracle is optional and reads null when absent', () => {
		expect(parseRun(['score', ...SCORE_REQUIRED]).designatedOracle).toBeNull()
	})

	it('--designated-oracle takes the space and the equals forms', () => {
		expect(
			parseRun(['score', ...SCORE_REQUIRED, '--designated-oracle', 'O-002'])
				.designatedOracle,
		).toBe('O-002')
		expect(
			parseRun(['score', ...SCORE_REQUIRED, '--designated-oracle=O-002'])
				.designatedOracle,
		).toBe('O-002')
	})

	it('--designated-oracle given twice is a usage error naming the flag, even with the same value', () => {
		for (const second of ['O-002', 'O-001']) {
			const { message } = parseUsageError([
				'score',
				...SCORE_REQUIRED,
				'--designated-oracle',
				'O-002',
				`--designated-oracle=${second}`,
			])
			expect(message).toBe('--designated-oracle given twice')
		}
	})

	it('--designated-oracle without a value names the flag', () => {
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--designated-oracle'])
				.message,
		).toBe('--designated-oracle requires a value')
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--designated-oracle='])
				.message,
		).toBe('--designated-oracle was given an empty value')
	})

	it('no other command takes --designated-oracle', () => {
		for (const command of [
			'compile',
			'seal',
			'preflight',
			'aggregate-strength',
		]) {
			expect(
				parseUsageError([command, '--designated-oracle', 'O-001']).message,
			).toContain('--designated-oracle')
		}
	})

	it('--oracle-scope is optional and reads null when absent', () => {
		expect(parseRun(['score', ...SCORE_REQUIRED]).oracleScope).toBeNull()
	})

	it('--oracle-scope takes contract or probe, in the space and the equals forms', () => {
		expect(
			parseRun(['score', ...SCORE_REQUIRED, '--oracle-scope', 'probe'])
				.oracleScope,
		).toBe('probe')
		expect(
			parseRun(['score', ...SCORE_REQUIRED, '--oracle-scope=contract'])
				.oracleScope,
		).toBe('contract')
	})

	it('--oracle-scope refuses any other value, naming the two it takes', () => {
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--oracle-scope', 'all'])
				.message,
		).toBe('--oracle-scope "all" is not one of contract, probe')
	})

	it('--oracle-scope given twice with different values is a usage error', () => {
		expect(
			parseUsageError([
				'score',
				...SCORE_REQUIRED,
				'--oracle-scope',
				'probe',
				'--oracle-scope=contract',
			]).message,
		).toBe(
			'--oracle-scope given twice with different values, "probe" and "contract"',
		)
	})

	it('no other command takes --oracle-scope', () => {
		for (const command of [
			'compile',
			'seal',
			'preflight',
			'aggregate-strength',
		]) {
			expect(
				parseUsageError([command, '--oracle-scope', 'probe']).message,
			).toContain('--oracle-scope')
		}
	})

	it('--scored-at is optional and reads null when absent', () => {
		expect(parseRun(['score', ...SCORE_REQUIRED]).scoredAt).toBeNull()
	})

	it('--scored-at takes the space and the equals forms', () => {
		expect(
			parseRun(['score', ...SCORE_REQUIRED, '--scored-at', '2026-11-19T12:00Z'])
				.scoredAt,
		).toBe('2026-11-19T12:00Z')
		expect(
			parseRun([
				'score',
				...SCORE_REQUIRED,
				'--scored-at=2026-11-19T12:00:00.250Z',
			]).scoredAt,
		).toBe('2026-11-19T12:00:00.250Z')
	})

	it('--scored-at refuses a value Rfc3339Utc refuses, naming the flag and the value', () => {
		for (const value of [
			'2026-11-19T12:00:00+00:00',
			'2026-11-19T12:00:00',
			'2026-11-19',
			'2026-02-30T00:00:00Z',
			'2026-11-19 12:00:00Z',
			'now',
		]) {
			expect(
				parseUsageError(['score', ...SCORE_REQUIRED, `--scored-at=${value}`])
					.message,
			).toBe(
				`--scored-at "${value}" is not an RFC 3339 UTC timestamp, such as 2026-11-19T12:00:00Z`,
			)
		}
	})

	it('--scored-at quotes a refused value as JSON, so a control character stays on the one diagnostic line', () => {
		expect(
			parseUsageError([
				'score',
				...SCORE_REQUIRED,
				'--scored-at',
				'2026-11-19T12:00:00Z\n',
			]).message,
		).toBe(
			'--scored-at "2026-11-19T12:00:00Z\\n" is not an RFC 3339 UTC timestamp, such as 2026-11-19T12:00:00Z',
		)
	})

	it('--scored-at without a value names the flag', () => {
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--scored-at']).message,
		).toBe('--scored-at requires a value')
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--scored-at=']).message,
		).toBe('--scored-at was given an empty value')
	})

	it('--scored-at accepts an identical repeat and refuses two different instants', () => {
		expect(
			parseRun([
				'score',
				...SCORE_REQUIRED,
				'--scored-at',
				'2026-11-19T12:00:00Z',
				'--scored-at=2026-11-19T12:00:00Z',
			]).scoredAt,
		).toBe('2026-11-19T12:00:00Z')
		expect(
			parseUsageError([
				'score',
				...SCORE_REQUIRED,
				'--scored-at',
				'2026-11-19T12:00:00Z',
				'--scored-at',
				'2026-11-20T12:00:00Z',
			]).message,
		).toBe(
			'--scored-at given twice with different values, "2026-11-19T12:00:00Z" and "2026-11-20T12:00:00Z"',
		)
	})

	it('a missing required flag is reported before a malformed --scored-at', () => {
		expect(
			parseUsageError(['score', '--record', 'record.json', '--scored-at=now'])
				.message,
		).toContain('score requires')
	})

	it('no other command takes --scored-at', () => {
		for (const command of [
			'compile',
			'seal',
			'preflight',
			'aggregate-strength',
		]) {
			expect(
				parseUsageError([command, '--scored-at', '2026-11-19T12:00:00Z'])
					.message,
			).toBe(`unknown flag "--scored-at" for ${command}`)
		}
	})

	it('takes no --run-id: no such flag exists for score', () => {
		const { message } = parseUsageError([
			'score',
			...SCORE_REQUIRED,
			'--run-id',
			'r-1',
		])
		expect(message).toContain('--run-id')
	})

	it('isolation-manifest, evaluator-configuration, and private-manifest are each optional', () => {
		const parsed = parseRun(['score', ...SCORE_REQUIRED])
		expect(parsed.inputs).toEqual({
			record: ['record.json'],
			contract: 'contract.json',
			probe: 'probe.json',
			'preflight-verdict': 'preflight-verdict.json',
			policy: 'policy.json',
		})
		expect(parsed.corpusRoot).toBeNull()
	})

	it('--corpus-root is optional even though --corpus-digest is required', () => {
		expect(parseRun(['score', ...SCORE_REQUIRED]).corpusRoot).toBeNull()
		const { message } = parseUsageError([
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
		])
		expect(message).toContain('--corpus-digest')
	})

	it('collects every --record occurrence in presentation order', () => {
		const parsed = parseRun([
			'score',
			...SCORE_REQUIRED,
			'--record',
			'trial-2.json',
			'--record=trial-3.json',
		])
		expect(parsed.inputs.record).toEqual([
			'record.json',
			'trial-2.json',
			'trial-3.json',
		])
	})

	it('rejects two repeated --record flags that both name stdin', () => {
		const { message } = parseUsageError([
			'score',
			...SCORE_REQUIRED,
			'--record',
			'-',
			'--record',
			'-',
		])
		expect(message).toContain('--record')
		expect(message).toContain('stdin')
	})

	it('a missing required input names the flag that is absent', () => {
		const { message } = parseUsageError([
			'score',
			'--contract',
			'contract.json',
			'--probe',
			'probe.json',
			'--preflight-verdict',
			'preflight-verdict.json',
			'--policy',
			'policy.json',
			'--corpus-digest',
			'sha256:0000000000000000000000000000000000000000000000000000000000000001',
		])
		expect(message).toContain('--record')
		expect(message).toContain('score')
	})

	it('rejects --strict-inputs and --no-strict-inputs, the same way preflight does', () => {
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--strict-inputs']).message,
		).toContain('--strict-inputs')
		expect(
			parseUsageError(['score', ...SCORE_REQUIRED, '--no-strict-inputs'])
				.message,
		).toContain('--no-strict-inputs')
	})

	it('accepts --strict, promoting CONCERNS the same way every other command does', () => {
		expect(parseRun(['score', ...SCORE_REQUIRED, '--strict']).strict).toBe(true)
	})

	it('COMMANDS names all five commands, score and aggregate-strength included', () => {
		expect(COMMANDS).toEqual([
			'compile',
			'seal',
			'preflight',
			'score',
			'aggregate-strength',
		])
	})
})
