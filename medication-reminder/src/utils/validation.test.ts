import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import { validateMedication, validateFrequencyPeriodMatch } from './validation'
import { DosageUnit, DosagePeriod, DailyFrequency, TakingMethod } from '../types'

/**
 * Feature: medication-reminder, Property 1: 药品信息完整性验证
 * 对于任何药品添加操作，当缺少必填字段（名称、剂量、单位、频次、服用方式）时，
 * 系统应该拒绝保存并要求完整输入
 * Validates: Requirements 1.1
 */
describe('Property 1: 药品信息完整性验证', () => {
  // 生成有效药品数据的arbitrary
  const validMedicationArb = fc.record({
    id: fc.uuid(),
    name: fc.string({ minLength: 1 }).filter(s => s.trim().length > 0),
    dosage: fc.integer({ min: 1, max: 1000 }),
    unit: fc.constantFrom(...Object.values(DosageUnit)),
    dailyFrequency: fc.constantFrom(1, 2, 3) as fc.Arbitrary<DailyFrequency>,
    takingMethod: fc.constantFrom(...Object.values(TakingMethod)),
    createdAt: fc.date().map(d => d.toISOString()),
    updatedAt: fc.date().map(d => d.toISOString()),
  }).chain(med => {
    // 根据频次生成匹配的时段
    const periodsArb = med.dailyFrequency === 3
      ? fc.constant([DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER])
      : fc.shuffledSubarray(
          [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER],
          { minLength: med.dailyFrequency, maxLength: med.dailyFrequency }
        )
    return periodsArb.map(periods => ({ ...med, periods }))
  })

  it('应该接受所有必填字段都完整的药品', () => {
    fc.assert(
      fc.property(validMedicationArb, (medication) => {
        const result = validateMedication(medication)
        expect(result.valid).toBe(true)
        expect(result.errors).toHaveLength(0)
      }),
      { numRuns: 100 }
    )
  })

  it('应该拒绝缺少名称的药品', () => {
    fc.assert(
      fc.property(
        validMedicationArb,
        fc.constantFrom('', '   ', '\t', '\n'),
        (medication, emptyName) => {
          const invalidMed = { ...medication, name: emptyName }
          const result = validateMedication(invalidMed)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('名称'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('应该拒绝剂量为0或负数的药品', () => {
    fc.assert(
      fc.property(
        validMedicationArb,
        fc.integer({ max: 0 }),
        (medication, invalidDosage) => {
          const invalidMed = { ...medication, dosage: invalidDosage }
          const result = validateMedication(invalidMed)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('剂量'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('应该拒绝缺少单位的药品', () => {
    fc.assert(
      fc.property(validMedicationArb, (medication) => {
        const invalidMed = { ...medication, unit: undefined as unknown as DosageUnit }
        const result = validateMedication(invalidMed)
        expect(result.valid).toBe(false)
        expect(result.errors.some(e => e.includes('单位'))).toBe(true)
      }),
      { numRuns: 100 }
    )
  })

  it('应该拒绝无效频次的药品', () => {
    fc.assert(
      fc.property(
        validMedicationArb,
        fc.integer().filter(n => n !== 1 && n !== 2 && n !== 3),
        (medication, invalidFreq) => {
          const invalidMed = { ...medication, dailyFrequency: invalidFreq as DailyFrequency }
          const result = validateMedication(invalidMed)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('频次'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('应该拒绝缺少时段的药品', () => {
    fc.assert(
      fc.property(validMedicationArb, (medication) => {
        const invalidMed = { ...medication, periods: [] }
        const result = validateMedication(invalidMed)
        expect(result.valid).toBe(false)
      }),
      { numRuns: 100 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 2: 频次与时段匹配规则
 * 对于任何药品配置，服用时段的数量必须等于每日频次
 * （1次对应1个时段，2次对应2个时段，3次对应3个时段且自动选择全部）
 * Validates: Requirements 1.2, 1.3, 1.4
 */
describe('Property 2: 频次与时段匹配规则', () => {
  const allPeriods = [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER]

  it('频次为1时，只能选择1个时段', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...allPeriods),
        (period) => {
          const result = validateFrequencyPeriodMatch(1, [period])
          expect(result.valid).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('频次为1时，选择多个时段应该失败', () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(allPeriods, { minLength: 2, maxLength: 3 }),
        (periods) => {
          const result = validateFrequencyPeriodMatch(1, periods)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('1次/天'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('频次为2时，必须选择2个时段', () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(allPeriods, { minLength: 2, maxLength: 2 }),
        (periods) => {
          const result = validateFrequencyPeriodMatch(2, periods)
          expect(result.valid).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('频次为2时，选择1个或3个时段应该失败', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constantFrom(...allPeriods).map(p => [p]),
          fc.constant(allPeriods)
        ),
        (periods) => {
          const result = validateFrequencyPeriodMatch(2, periods)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('2次/天'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('频次为3时，必须选择全部三个时段', () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(allPeriods, { minLength: 3, maxLength: 3 }),
        (periods) => {
          const result = validateFrequencyPeriodMatch(3, periods)
          expect(result.valid).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('频次为3时，选择少于3个时段应该失败', () => {
    fc.assert(
      fc.property(
        fc.shuffledSubarray(allPeriods, { minLength: 1, maxLength: 2 }),
        (periods) => {
          const result = validateFrequencyPeriodMatch(3, periods)
          expect(result.valid).toBe(false)
          expect(result.errors.some(e => e.includes('3次/天'))).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('对于任何频次，时段数量必须等于频次', () => {
    fc.assert(
      fc.property(
        fc.constantFrom(1, 2, 3) as fc.Arbitrary<DailyFrequency>,
        (frequency) => {
          // 生成正确数量的时段
          const periods = frequency === 3 
            ? allPeriods 
            : allPeriods.slice(0, frequency)
          
          const result = validateFrequencyPeriodMatch(frequency, periods)
          expect(result.valid).toBe(true)
          expect(periods.length).toBe(frequency)
        }
      ),
      { numRuns: 100 }
    )
  })
})