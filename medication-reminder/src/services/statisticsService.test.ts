import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { StatisticsService } from './statisticsService'
import { MedicationService } from './medicationService'
import { DosageService } from './dosageService'
import { DosageUnit, DosagePeriod, DailyFrequency, TakingMethod } from '../types'
import { getToday } from '../utils/date'

beforeEach(() => {
  localStorage.clear()
})

// 生成有效药品输入的arbitrary
const validMedicationInputArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
  dosage: fc.integer({ min: 1, max: 1000 }),
  unit: fc.constantFrom(...Object.values(DosageUnit)),
  dailyFrequency: fc.constantFrom(1, 2, 3) as fc.Arbitrary<DailyFrequency>,
  takingMethod: fc.constantFrom(...Object.values(TakingMethod)),
}).chain(med => {
  const periodsArb = med.dailyFrequency === 3
    ? fc.constant([DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER])
    : fc.shuffledSubarray(
        [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER],
        { minLength: med.dailyFrequency, maxLength: med.dailyFrequency }
      )
  return periodsArb.map(periods => ({ ...med, periods }))
})

/**
 * Feature: medication-reminder, Property 9: 统计数据完整性
 * 对于任何统计计算，结果必须包含服药完成率和未服用次数等关键指标
 * Validates: Requirements 4.3
 */
describe('Property 9: 统计数据完整性', () => {
  it('统计结果应包含所有必要的关键指标', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        fc.integer({ min: 1, max: 7 }),
        (medicationInputs, days) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const statsService = new StatisticsService()

          // 添加药品
          const medications = medicationInputs.map(input => medService.addMedication(input))

          // 创建一些服药记录
          medications.forEach(med => {
            med.periods.forEach(period => {
              dosageService.getDosageRecord(med.id, getToday(), period)
            })
          })

          // 获取统计数据
          const stats = statsService.getStatistics(days)

          // 验证统计结果包含所有必要字段
          expect(stats).toHaveProperty('totalDays')
          expect(stats).toHaveProperty('totalDosages')
          expect(stats).toHaveProperty('completedDosages')
          expect(stats).toHaveProperty('missedDosages')
          expect(stats).toHaveProperty('complianceRate')
          expect(stats).toHaveProperty('dailyStats')

          // 验证数值类型正确
          expect(typeof stats.totalDays).toBe('number')
          expect(typeof stats.totalDosages).toBe('number')
          expect(typeof stats.completedDosages).toBe('number')
          expect(typeof stats.missedDosages).toBe('number')
          expect(typeof stats.complianceRate).toBe('number')
          expect(Array.isArray(stats.dailyStats)).toBe(true)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('完成率应该在0-100之间', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const statsService = new StatisticsService()

          // 添加药品并创建记录
          const medications = medicationInputs.map(input => medService.addMedication(input))
          medications.forEach(med => {
            med.periods.forEach(period => {
              dosageService.getDosageRecord(med.id, getToday(), period)
            })
          })

          const stats = statsService.getStatistics(7)

          expect(stats.complianceRate).toBeGreaterThanOrEqual(0)
          expect(stats.complianceRate).toBeLessThanOrEqual(100)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('已完成数 + 未完成数 = 总数', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        (medicationInputs, completionStatuses) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const statsService = new StatisticsService()

          // 添加药品
          const medications = medicationInputs.map(input => medService.addMedication(input))

          // 创建记录并随机设置完成状态
          let statusIndex = 0
          medications.forEach(med => {
            med.periods.forEach(period => {
              const record = dosageService.getDosageRecord(med.id, getToday(), period)
              const shouldComplete = completionStatuses[statusIndex % completionStatuses.length]
              if (shouldComplete) {
                dosageService.updateDosageStatus(record.id, true)
              }
              statusIndex++
            })
          })

          const stats = statsService.getStatistics(7)

          // 验证数学关系
          expect(stats.completedDosages + stats.missedDosages).toBe(stats.totalDosages)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('每日统计应包含日期、完成率和未服用药物列表', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const statsService = new StatisticsService()

          // 添加药品并创建今天的记录
          const medication = medService.addMedication(medicationInput)
          medication.periods.forEach(period => {
            dosageService.getDosageRecord(medication.id, getToday(), period)
          })

          const stats = statsService.getStatistics(7)

          // 验证每日统计结构
          stats.dailyStats.forEach(dailyStat => {
            expect(dailyStat).toHaveProperty('date')
            expect(dailyStat).toHaveProperty('totalDosages')
            expect(dailyStat).toHaveProperty('completedDosages')
            expect(dailyStat).toHaveProperty('complianceRate')
            expect(dailyStat).toHaveProperty('missedMedications')
            expect(Array.isArray(dailyStat.missedMedications)).toBe(true)
          })
        }
      ),
      { numRuns: 50 }
    )
  })

  it('数据不足7天时应只统计现有数据', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 只添加今天的数据
          const medication = medService.addMedication(medicationInput)
          medication.periods.forEach(period => {
            dosageService.getDosageRecord(medication.id, getToday(), period)
          })

          // 创建新的统计服务实例以读取最新数据
          const statsService = new StatisticsService()
          const stats = statsService.getStatistics(7)

          // 应该只有1天的数据
          expect(stats.totalDays).toBe(1)
          expect(stats.dailyStats.length).toBe(1)
        }
      ),
      { numRuns: 50 }
    )
  })
})