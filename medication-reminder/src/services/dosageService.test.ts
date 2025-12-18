import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { DosageService } from './dosageService'
import { MedicationService } from './medicationService'
import { DosageUnit, DosagePeriod, DailyFrequency, TakingMethod } from '../types'
import { getToday, getYesterday } from '../utils/date'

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
 * Feature: medication-reminder, Property 6: 服药状态切换
 * 对于任何药物，点击操作应该将其服用状态从"未服用"切换为"已服用"，
 * 或从"已服用"切换为"未服用"
 * Validates: Requirements 2.5
 */
describe('Property 6: 服药状态切换', () => {
  it('切换操作应该反转服药状态', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          
          // 使用药品配置的第一个时段
          const period = medication.periods[0]

          // 获取初始记录
          const initialRecord = dosageService.getDosageRecord(medication.id, getToday(), period)
          const initialStatus = initialRecord.completed

          // 切换状态
          const toggledRecord = dosageService.toggleDosageStatus(initialRecord.id)

          // 验证状态已反转
          expect(toggledRecord.completed).toBe(!initialStatus)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('连续两次切换应该恢复原始状态', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          const period = medication.periods[0]

          // 获取初始记录
          const initialRecord = dosageService.getDosageRecord(medication.id, getToday(), period)
          const initialStatus = initialRecord.completed

          // 切换两次
          const firstToggle = dosageService.toggleDosageStatus(initialRecord.id)
          const secondToggle = dosageService.toggleDosageStatus(firstToggle.id)

          // 验证恢复原始状态
          expect(secondToggle.completed).toBe(initialStatus)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('更新为已服用状态应该设置completedAt时间戳', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          const period = medication.periods[0]

          // 获取记录并设置为已服用
          const record = dosageService.getDosageRecord(medication.id, getToday(), period)
          const updatedRecord = dosageService.updateDosageStatus(record.id, true)

          // 验证completedAt已设置
          expect(updatedRecord.completed).toBe(true)
          expect(updatedRecord.completedAt).toBeDefined()
        }
      ),
      { numRuns: 100 }
    )
  })

  it('更新为未服用状态应该清除completedAt时间戳', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          const period = medication.periods[0]

          // 获取记录，先设置为已服用，再设置为未服用
          const record = dosageService.getDosageRecord(medication.id, getToday(), period)
          dosageService.updateDosageStatus(record.id, true)
          const updatedRecord = dosageService.updateDosageStatus(record.id, false)

          // 验证completedAt已清除
          expect(updatedRecord.completed).toBe(false)
          expect(updatedRecord.completedAt).toBeUndefined()
        }
      ),
      { numRuns: 100 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 7: 刷新操作完整性
 * 对于任何刷新操作，执行后前一天所有药物应标记为已服用，当天所有药物应重置为未服用状态
 * Validates: Requirements 3.1, 3.2
 */
describe('Property 7: 刷新操作完整性', () => {
  it('刷新后昨天所有未服用药物应标记为已服用', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const yesterday = getYesterday()

          // 添加药品并创建昨天的记录（保持未服用状态）
          const medications = medicationInputs.map(input => medService.addMedication(input))
          
          medications.forEach(med => {
            med.periods.forEach(period => {
              dosageService.getDosageRecord(med.id, yesterday, period)
            })
          })

          // 执行刷新
          dosageService.refresh()

          // 重新加载并验证昨天的记录都已标记为已服用
          dosageService.reload()
          const yesterdayRecords = dosageService.getRecordsByDate(yesterday)
          
          yesterdayRecords.forEach(record => {
            expect(record.completed).toBe(true)
          })
        }
      ),
      { numRuns: 50 }
    )
  })

  it('刷新后今天所有药物应重置为未服用', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const today = getToday()

          // 添加药品并创建今天的记录，设置为已服用
          const medications = medicationInputs.map(input => medService.addMedication(input))
          
          medications.forEach(med => {
            med.periods.forEach(period => {
              const record = dosageService.getDosageRecord(med.id, today, period)
              dosageService.updateDosageStatus(record.id, true)
            })
          })

          // 执行刷新
          dosageService.refresh()

          // 重新加载并验证今天的记录都已重置为未服用
          dosageService.reload()
          const todayRecords = dosageService.getRecordsByDate(today)
          
          todayRecords.forEach(record => {
            expect(record.completed).toBe(false)
          })
        }
      ),
      { numRuns: 50 }
    )
  })

  it('刷新操作同时处理昨天和今天的记录', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const today = getToday()
          const yesterday = getYesterday()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          const period = medication.periods[0]

          // 创建昨天的记录（未服用）
          dosageService.getDosageRecord(medication.id, yesterday, period)
          
          // 创建今天的记录并设置为已服用
          const todayRecord = dosageService.getDosageRecord(medication.id, today, period)
          dosageService.updateDosageStatus(todayRecord.id, true)

          // 执行刷新
          dosageService.refresh()

          // 重新加载并验证
          dosageService.reload()
          
          // 昨天应该是已服用
          const yesterdayRecords = dosageService.getRecordsByDate(yesterday)
          expect(yesterdayRecords.every(r => r.completed)).toBe(true)
          
          // 今天应该是未服用
          const todayRecords = dosageService.getRecordsByDate(today)
          expect(todayRecords.every(r => !r.completed)).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })
})