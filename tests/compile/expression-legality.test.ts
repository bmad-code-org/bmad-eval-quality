import { describe, expect, it } from 'vitest'
import {
	checkOperandLegality,
	checkQuantifierNesting,
	checkQuantifierOverNonCollection,
	checkReferenceSetResolution,
	checkRegexConstructs,
	regexRejection,
	regexRejectionsOf,
} from '../../src/core/compile/expression-legality.ts'
import { regexMatch } from '../../src/core/evaluate/operators.ts'
import { EvalContract } from '../../src/core/schemas/eval-contract.ts'
import { RuntimeFault } from '../../src/core/schemas/faults.ts'
import { gateCContract } from '../schemas/fixtures/gate-c-contract.ts'
import { populatedContract } from '../schemas/fixtures/relevance-contracts.ts'
import { structuralFailureOf } from './helpers.ts'

describe('all five checks: positive whole-fixture regression', () => {
	it('fixture 16: all five checks pass with no throw against populatedContract and gateCContract', () => {
		for (const raw of [populatedContract, gateCContract]) {
			const contract = EvalContract.parse(raw)
			expect(() => checkOperandLegality(contract)).not.toThrow()
			expect(() => checkRegexConstructs(contract)).not.toThrow()
			expect(() => checkQuantifierNesting(contract)).not.toThrow()
			expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
			expect(() => checkReferenceSetResolution(contract)).not.toThrow()
		}
	})
})

describe('checkOperandLegality: malformed-operator-expression', () => {
	it("fixture 17: ad5-admissions.test.ts's reference-set-outside-legal-positions mutation throws", () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'equality',
			operands: [
				{ referenceSet: 'expected-things' },
				{ referenceSet: 'expected-things' },
			],
		}
		const failure = structuralFailureOf(() => checkOperandLegality(contract))
		expect(failure.code).toBe('malformed-operator-expression')
	})

	it('fixture 28: artifactPath names the exact operand position as well as the oracle', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'equality',
			operands: [
				{ referenceSet: 'expected-things' },
				{ referenceSet: 'expected-things' },
			],
		}
		const failure = structuralFailureOf(() => checkOperandLegality(contract))
		expect(failure.artifactPath).toBe(
			'EvalContract.oracles[id=O-001].check.operands[0]',
		)
	})

	const pointer = { pointer: '/interactions/list/response-body/items' }
	const literal = { literal: 'illegal-here' }
	const referenceSet = { referenceSet: 'expected-things' }
	const illegalOperandCases: {
		label: string
		check: Record<string, unknown>
		path: string
	}[] = [
		{
			label: 'equality operand 0',
			check: { op: 'equality', operands: [referenceSet, pointer] },
			path: 'operands[0]',
		},
		{
			label: 'equality operand 1',
			check: { op: 'equality', operands: [pointer, referenceSet] },
			path: 'operands[1]',
		},
		{
			label: 'deep-equality operand 0',
			check: { op: 'deep-equality', operands: [referenceSet, pointer] },
			path: 'operands[0]',
		},
		{
			label: 'deep-equality operand 1',
			check: { op: 'deep-equality', operands: [pointer, referenceSet] },
			path: 'operands[1]',
		},
		{
			label: 'containment container',
			check: { op: 'containment', operands: [literal, pointer] },
			path: 'operands[0]',
		},
		{
			label: 'existence operand',
			check: { op: 'existence', operands: [literal] },
			path: 'operands[0]',
		},
		{
			label: 'absence operand',
			check: { op: 'absence', operands: [literal] },
			path: 'operands[0]',
		},
		{
			label: 'regex operand',
			check: { op: 'regex', operands: [literal], pattern: '^x$' },
			path: 'operands[0]',
		},
		{
			label: 'set-membership value',
			check: { op: 'set-membership', operands: [literal, { literal: ['x'] }] },
			path: 'operands[0]',
		},
		{
			label: 'ordering operand',
			check: {
				op: 'ordering',
				operands: [literal],
				key: 'id',
				order: 'ascending',
			},
			path: 'operands[0]',
		},
		{
			label: 'count-tolerance operand',
			check: {
				op: 'count-tolerance',
				operands: [literal],
				expected: 1,
				tolerance: 0,
				relative: false,
			},
			path: 'operands[0]',
		},
		{
			label: 'shape operand',
			check: {
				op: 'shape',
				operands: [literal],
				descriptor: { requiredKeys: [], permittedKeys: [], types: {} },
			},
			path: 'operands[0]',
		},
		{
			label: 'covers-by-key expected',
			check: {
				op: 'covers-by-key',
				operands: [literal, pointer],
				expectedKey: 'id',
				actualKey: 'id',
			},
			path: 'operands[0]',
		},
		{
			label: 'covers-by-key actual',
			check: {
				op: 'covers-by-key',
				operands: [referenceSet, literal],
				expectedKey: 'id',
				actualKey: 'id',
			},
			path: 'operands[1]',
		},
		{
			label: 'for-all collection',
			check: {
				op: 'for-all',
				collection: literal,
				predicate: { op: 'existence', operands: [pointer] },
			},
			path: 'collection',
		},
		{
			label: 'for-any collection',
			check: {
				op: 'for-any',
				collection: literal,
				predicate: { op: 'existence', operands: [pointer] },
			},
			path: 'collection',
		},
	]

	it.each(illegalOperandCases)('rejects $label', ({ check, path }) => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = check
		const failure = structuralFailureOf(() => checkOperandLegality(contract))
		expect(failure.code).toBe('malformed-operator-expression')
		expect(failure.artifactPath).toContain(path)
	})

	it('rejects ordering over a call-inputs pointer', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'ordering',
			operands: [{ pointer: '/interactions/list/call-inputs/query/limit' }],
			key: 'id',
			order: 'ascending',
		}
		expect(structuralFailureOf(() => checkOperandLegality(contract)).code).toBe(
			'malformed-operator-expression',
		)
	})

	it('rejects duplicate expectedKey values in a covers-by-key reference set', () => {
		const contract = structuredClone(populatedContract) as any
		contract.referenceSets['expected-things'].members[1].id = 't-1'
		const failure = structuralFailureOf(() => checkOperandLegality(contract))
		expect(failure.code).toBe('malformed-operator-expression')
		expect(failure.artifactPath).toContain(
			'referenceSets[id=expected-things].members[1].id',
		)
	})

	// `coversByKey` returns false for the whole collection when one declared
	// member lacks `expectedKey`, which reads as a detected defect in the
	// system under test. The compiler used to walk past exactly that member.
	it('rejects a covers-by-key reference set whose member lacks expectedKey', () => {
		const contract = structuredClone(populatedContract) as any
		contract.referenceSets['expected-things'].members[1] = { notId: 't-2' }
		const failure = structuralFailureOf(() => checkOperandLegality(contract))
		expect(failure.code).toBe('malformed-operator-expression')
		expect(failure.artifactPath).toContain(
			'referenceSets[id=expected-things].members[1].id',
		)
		expect(failure.message).toContain('no expectedKey "id"')
	})

	// `set-membership`'s set position reads the single declared key off each
	// member, so these two are the shapes that leave nothing to read. Rejecting
	// them here is what makes the resolver's projection total.
	describe("a reference set in set-membership's set position", () => {
		const withSetMembership = (): any => {
			const contract = structuredClone(populatedContract) as any
			contract.oracles[0].check = {
				op: 'for-all',
				collection: { pointer: '/interactions/list/response-body/items' },
				predicate: {
					op: 'set-membership',
					operands: [{ pointer: '@/id' }, { referenceSet: 'expected-things' }],
				},
			}
			return contract
		}

		it('passes when the set declares one key and every member carries it', () => {
			expect(() => checkOperandLegality(withSetMembership())).not.toThrow()
		})

		it('rejects a set declaring more than one key, naming the operand position', () => {
			const contract = withSetMembership()
			contract.referenceSets['expected-things'].keys = ['id', 'tenant']
			const failure = structuralFailureOf(() => checkOperandLegality(contract))
			expect(failure.code).toBe('malformed-operator-expression')
			expect(failure.artifactPath).toBe(
				'EvalContract.oracles[id=O-001].check.predicate.operands[1]',
			)
			expect(failure.message).toContain('declares 2 keys')
		})

		it('rejects a member carrying no own property for the declared key', () => {
			const contract = withSetMembership()
			contract.referenceSets['expected-things'].members[2] = { notId: 't-3' }
			const failure = structuralFailureOf(() => checkOperandLegality(contract))
			expect(failure.code).toBe('malformed-operator-expression')
			expect(failure.artifactPath).toBe(
				'EvalContract.referenceSets[id=expected-things].members[2].id',
			)
		})

		// An undeclared identifier belongs to `checkReferenceSetResolution`
		// under `unresolved-reference-set`, so this check stays quiet about it.
		it('stays quiet about an undeclared reference set', () => {
			const contract = withSetMembership()
			contract.oracles[0].check.predicate.operands[1] = {
				referenceSet: 'never-declared',
			}
			expect(() => checkOperandLegality(contract)).not.toThrow()
			expect(
				structuralFailureOf(() => checkReferenceSetResolution(contract)).code,
			).toBe('unresolved-reference-set')
		})

		// A literal set carries no declaration to read keys off, so the guard
		// has nothing to say about it.
		it('stays quiet about a literal set operand', () => {
			const contract = withSetMembership()
			contract.oracles[0].check.predicate.operands[1] = {
				literal: ['t-1', 't-2'],
			}
			expect(() => checkOperandLegality(contract)).not.toThrow()
		})

		it('stays quiet when the contract declares no reference sets at all', () => {
			const contract = withSetMembership()
			contract.referenceSets = null
			expect(() => checkOperandLegality(contract)).not.toThrow()
		})
	})
})

describe('checkRegexConstructs: malformed-operator-expression', () => {
	it("fixture 18: ad5-admissions.test.ts's two regex-construct mutations each throw", () => {
		const backreference = structuredClone(populatedContract) as any
		backreference.oracles[0].check = {
			op: 'regex',
			operands: [{ pointer: '/interactions/list/response-body/items' }],
			pattern: '^(a)\\1$',
		}
		expect(
			structuralFailureOf(() => checkRegexConstructs(backreference)).code,
		).toBe('malformed-operator-expression')

		const lookbehind = structuredClone(populatedContract) as any
		lookbehind.oracles[0].check = {
			op: 'regex',
			operands: [{ pointer: '/interactions/list/response-body/items' }],
			pattern: '^(?<=a)b$',
		}
		expect(
			structuralFailureOf(() => checkRegexConstructs(lookbehind)).code,
		).toBe('malformed-operator-expression')
	})

	it('fixture 19: a pattern carrying neither construct does not throw', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'regex',
			operands: [{ pointer: '/interactions/list/response-body/items' }],
			pattern: '^[a-z]+$',
		}
		expect(() => checkRegexConstructs(contract)).not.toThrow()
	})

	it.each([
		['named backreference', '^(?<word>a)\\k<word>$'],
		['negative lookbehind', '^(?<!a)b$'],
	])('rejects a %s', (_label, pattern) => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'regex',
			operands: [{ pointer: '/interactions/list/response-body/items' }],
			pattern,
		}
		expect(structuralFailureOf(() => checkRegexConstructs(contract)).code).toBe(
			'malformed-operator-expression',
		)
	})

	it.each([
		['unanchored top-level alternation', '^a|b$'],
		['escaped trailing dollar', '^price\\$'],
		['invalid ECMA-262 source', '^[a-$'],
	])('rejects an %s', (_label, pattern) => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'regex',
			operands: [{ pointer: '/interactions/list/response-body/items' }],
			pattern,
		}
		expect(structuralFailureOf(() => checkRegexConstructs(contract)).code).toBe(
			'malformed-operator-expression',
		)
	})
})

// The two patterns a behavioral evaluation sealed cleanly and the evaluator
// then refused mid-run, after paid target calls: both carry a quantified group
// whose contents are themselves quantified.
const SEALED_THEN_REFUSED = [
	String.raw`^\s*(?:(?:[hH][iI]|[hH][eE][yY])[^\n]*\n+)?[^.!?\n]*(?:[bB][lL][oO][cC][kK][eE][dD])[\s\S]*$`,
	String.raw`^[\s\S]*(?:[iI][fF] ([iI][tT]'?[sS] )?[uU][sS][eE][fF][uU][lL])[\s\S]*$`,
]

function withRegexOracle(pattern: string) {
	const contract = structuredClone(populatedContract) as any
	contract.oracles[0].check = {
		op: 'regex',
		operands: [{ pointer: '/interactions/list/response-body/items' }],
		pattern,
	}
	return contract
}

describe('checkRegexConstructs: every refusal the evaluator makes is refused at compile', () => {
	it.each(SEALED_THEN_REFUSED)(
		'rejects the nested-quantifier pattern %s, naming the oracle and the pattern',
		(pattern) => {
			const contract = withRegexOracle(pattern)
			const failure = structuralFailureOf(() => checkRegexConstructs(contract))
			expect(failure.code).toBe('malformed-operator-expression')
			expect(failure.artifactPath).toBe(
				`EvalContract.oracles[id=${contract.oracles[0].id}].check.pattern`,
			)
			expect(failure.message).toContain(pattern)
			expect(failure.message).toContain('nested-quantifier shape')
		},
	)

	it.each([
		['nested plus', '^(a+)+$'],
		['nested star', '^(?:a*)*$'],
		['quantified group with a counted quantifier inside', '^(?:a{1,3})+$'],
		['optional group holding a quantified escape', String.raw`^(?:x\n+)?$`],
	])('rejects a %s', (_label, pattern) => {
		expect(regexRejection(pattern)).toMatch(/nested-quantifier shape/)
	})

	it('rejects a source over the evaluator limit', () => {
		expect(regexRejection(`^${'a'.repeat(5000)}$`)).toMatch(
			/regex source limit/,
		)
	})

	// The drift guard: compile admits a pattern exactly when the evaluator runs
	// it. An admitted pattern must reach matching, whatever the input; a refused
	// anchored pattern must be one the evaluator refuses too.
	it.each([
		...SEALED_THEN_REFUSED,
		'^(a+)+$',
		'^(?:a|b)+$',
		'^(?:GET|POST)+$',
		'^[a-z]+(?:-[a-z]+)?$',
		String.raw`^\d{3}-\d{4}$`,
		String.raw`^[(]+[)]+$`,
		String.raw`^\(a+\)+$`,
		'^(a)\\1$',
		'^(?<=a)b$',
		'^[a-$',
		'^(?:x?)+$',
		'^a{2}(?:b{1,2})$',
	])('compile and the evaluator agree on %s', (pattern) => {
		const compileRefuses = regexRejection(pattern) !== null
		let evaluatorRefuses = false
		try {
			regexMatch('a', pattern, 1_000_000, 'EvalContract.oracles[id=O].check')
		} catch (error) {
			if (!(error instanceof RuntimeFault)) throw error
			evaluatorRefuses = true
		}
		expect(compileRefuses).toBe(evaluatorRefuses)
	})
})

describe('regexRejectionsOf', () => {
	it('lists every refused regex operand under an expression with its path and reason', () => {
		const rejections = regexRejectionsOf({
			op: 'all',
			operands: [
				{
					op: 'regex',
					operands: [{ pointer: '/interactions/a/stdout' }],
					pattern: '^ok$',
				},
				{
					op: 'not',
					operands: [
						{
							op: 'regex',
							operands: [{ pointer: '/interactions/a/stdout' }],
							pattern: SEALED_THEN_REFUSED[1]!,
						},
					],
				},
			],
		} as any)
		expect(rejections).toEqual([
			{
				path: '.operands[1].operands[0].pattern',
				pattern: SEALED_THEN_REFUSED[1],
				reason: expect.stringContaining('nested-quantifier shape'),
			},
		])
	})

	it('is empty for an expression with no refused operand', () => {
		expect(
			regexRejectionsOf({
				op: 'regex',
				operands: [{ pointer: '/interactions/a/stdout' }],
				pattern: '^ok$',
			} as any),
		).toEqual([])
	})
})

describe('checkQuantifierOverNonCollection: quantifier-over-non-collection', () => {
	it.each(['for-all', 'for-any'])(
		'fixture 20: %s over a scalar field throws',
		(op) => {
			const contract = structuredClone(populatedContract) as any
			contract.oracles[0].check = {
				op,
				collection: { pointer: '/interactions/create/response-body/id' },
				predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
			}
			const failure = structuralFailureOf(() =>
				checkQuantifierOverNonCollection(contract),
			)
			expect(failure.code).toBe('quantifier-over-non-collection')
		},
	)

	it('rejects an object-typed field as a definite non-collection', () => {
		const contract = structuredClone(populatedContract) as any
		contract.permittedInterfaces[0].operations[0].responseDescriptor.types.id =
			'object'
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/create/response-body/id' },
			predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
		}
		expect(
			structuralFailureOf(() => checkQuantifierOverNonCollection(contract))
				.code,
		).toBe('quantifier-over-non-collection')
	})

	it('gives a declared non-array type precedence over a contradictory collection location', () => {
		const contract = structuredClone(populatedContract) as any
		contract.permittedInterfaces[0].operations[1].responseDescriptor.types.items =
			'string'
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/list/response-body/items' },
			predicate: { op: 'existence', operands: [{ pointer: '@/id' }] },
		}
		expect(
			structuralFailureOf(() => checkQuantifierOverNonCollection(contract))
				.code,
		).toBe('quantifier-over-non-collection')
	})

	it('does not crash when operation IDs repeat across interfaces', () => {
		const contract = structuredClone(populatedContract) as any
		const duplicate = structuredClone(contract.permittedInterfaces[0])
		duplicate.logicalId = 'second-api'
		duplicate.operations = [structuredClone(duplicate.operations[0])]
		duplicate.operations[0].method = 'PUT'
		duplicate.operations[0].pathTemplate = '/other-things'
		contract.permittedInterfaces.push(duplicate)
		expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
	})

	it('does not crash when step IDs repeat', () => {
		const contract = structuredClone(populatedContract) as any
		contract.interactionPlan.push(structuredClone(contract.interactionPlan[0]))
		expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
	})

	it('fixture 21: a different scalar field on the same operation also throws', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/create/response-body/error' },
			predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
		}
		const failure = structuralFailureOf(() =>
			checkQuantifierOverNonCollection(contract),
		)
		expect(failure.code).toBe('quantifier-over-non-collection')
	})

	it('fixture 22: an undeclared first token does not throw (permissive default)', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/create/response-body/notAField' },
			predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
		}
		expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
	})

	it("a nested quantifier's own @-prefixed collection substitutes against its enclosing bound element and still throws on a scalar", () => {
		const contract = structuredClone(populatedContract) as any
		contract.permittedInterfaces[0].operations[0].responseDescriptor.types.name =
			'string'
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/create/response-body' },
			predicate: {
				op: 'for-any',
				collection: { pointer: '@/name' },
				predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
			},
		}
		const failure = structuralFailureOf(() =>
			checkQuantifierOverNonCollection(contract),
		)
		expect(failure.code).toBe('quantifier-over-non-collection')
		expect(failure.artifactPath).toContain('predicate.collection')
		expect(failure.message).toContain('/interactions/create/response-body/name')
	})

	it('a top-level relative collection stays available to the bound-scope check', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '@/items' },
			predicate: { op: 'existence', operands: [{ pointer: '@/id' }] },
		}
		expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
	})

	it('a nested relative collection with no pointer binding stays available to operand checks', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'for-all',
			collection: { literal: [] },
			predicate: {
				op: 'for-any',
				collection: { pointer: '@/items' },
				predicate: { op: 'existence', operands: [{ pointer: '@/x' }] },
			},
		}
		expect(() => checkQuantifierOverNonCollection(contract)).not.toThrow()
	})
})

describe('checkQuantifierNesting: quantifier-nesting-exceeded', () => {
	it("fixture 23: ad5-admissions.test.ts's two mutations (nested quantifier, covers-by-key inside one) each throw", () => {
		const nestedQuantifier = structuredClone(populatedContract) as any
		nestedQuantifier.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/list/response-body/items' },
			predicate: {
				op: 'for-any',
				collection: { pointer: '@/children' },
				predicate: { op: 'existence', operands: [{ pointer: '@/id' }] },
			},
		}
		expect(
			structuralFailureOf(() => checkQuantifierNesting(nestedQuantifier)).code,
		).toBe('quantifier-nesting-exceeded')

		const coversByKeyInside = structuredClone(populatedContract) as any
		coversByKeyInside.oracles[0].check = {
			op: 'for-all',
			collection: { pointer: '/interactions/list/response-body/items' },
			predicate: {
				op: 'covers-by-key',
				operands: [{ referenceSet: 'expected-things' }, { pointer: '@/rows' }],
				expectedKey: 'id',
				actualKey: 'id',
			},
		}
		expect(
			structuralFailureOf(() => checkQuantifierNesting(coversByKeyInside)).code,
		).toBe('quantifier-nesting-exceeded')
	})

	it('fixture 24: two sibling top-level quantifiers under an "all" do not throw (depth does not leak across branches)', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'all',
			operands: [
				{
					op: 'for-all',
					collection: { pointer: '/interactions/list/response-body/items' },
					predicate: { op: 'existence', operands: [{ pointer: '@/id' }] },
				},
				{
					op: 'for-any',
					collection: { pointer: '/interactions/list/response-body/items' },
					predicate: { op: 'existence', operands: [{ pointer: '@/id' }] },
				},
			],
		}
		expect(() => checkQuantifierNesting(contract)).not.toThrow()
	})
})

describe('checkReferenceSetResolution: unresolved-reference-set', () => {
	it("fixture 25: ad5-admissions.test.ts's mutation throws", () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check.operands[0] = { referenceSet: 'never-declared' }
		const failure = structuralFailureOf(() =>
			checkReferenceSetResolution(contract),
		)
		expect(failure.code).toBe('unresolved-reference-set')
	})

	it('fixture 26: an undeclared referenceSet in the SetOperand position throws via onSetOperand', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check = {
			op: 'set-membership',
			operands: [
				{ pointer: '/interactions/list/response-body/items' },
				{ referenceSet: 'never-declared' },
			],
		}
		const failure = structuralFailureOf(() =>
			checkReferenceSetResolution(contract),
		)
		expect(failure.code).toBe('unresolved-reference-set')
	})

	it('fixture 27: contract.referenceSets = null with a referenceSet operand present throws', () => {
		const contract = structuredClone(populatedContract) as any
		contract.referenceSets = null
		const failure = structuralFailureOf(() =>
			checkReferenceSetResolution(contract),
		)
		expect(failure.code).toBe('unresolved-reference-set')
	})

	it('does not resolve inherited constructor as a declared reference set', () => {
		const contract = structuredClone(populatedContract) as any
		contract.oracles[0].check.operands[0] = { referenceSet: 'constructor' }
		expect(
			structuralFailureOf(() => checkReferenceSetResolution(contract)).code,
		).toBe('unresolved-reference-set')
	})

	it('accepts constructor when it is an own declared reference-set property', () => {
		const contract = structuredClone(populatedContract) as any
		contract.referenceSets.constructor = {
			keys: ['id'],
			members: [{ id: 't-1' }],
			commentary: null,
		}
		contract.oracles[0].check.operands[0] = { referenceSet: 'constructor' }
		expect(() => checkReferenceSetResolution(contract)).not.toThrow()
	})
})
