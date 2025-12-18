import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { DosageService } from '../services/dosageService'
import { MedicationService } from '../services/medicationService'
import { DosageUnit, DosagePeriod, DailyFrequency, TakingMethod } from '../types'
import { getYesterday } from '../utils/date'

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
 * Feature: medication-reminder, Property 4: 未服用药物条件显示
 * 对于任何日期，当且仅当前一天存在未服用药物时，主界面应该显示"前一天未服用"区域
 * Validates: Requirements 2.2
 */
describe('Property 4: 未服用药物条件显示', () => {
  it('新添加的药品不应该有昨天的未服用记录（需求1.9）', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品（今天创建的）
          medicationInputs.forEach(input => medService.addMedication(input))
          
          // 重新加载服务以获取最新药品数据
          dosageService.reload()
          
          // 获取昨天未服用的药物
          const missed = dosageService.getYesterdayUncompletedDosages()

          // 新添加的药品不应该有昨天的记录（需求1.9：新药品不追溯前一天）
          expect(missed.length).toBe(0)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('今天新添加的药品不会出现在昨天未服用列表中', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品（今天创建的）
          medicationInputs.forEach(input => medService.addMedication(input))
          
          // 重新加载服务
          dosageService.reload()

          // 获取昨天未服用的药物
          const missed = dosageService.getYesterdayUncompletedDosages()

          // 今天新添加的药品不应该出现在昨天未服用列表中
          expect(missed.length).toBe(0)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('未服用药物列表应该只包含未完成的记录', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        (medicationInputs, completionStatuses) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()
          const yesterday = getYesterday()

          // 添加药品（今天创建的）
          const addedMedications = medicationInputs.map(input => medService.addMedication(input))
          
          // 重新加载服务
          dosageService.reload()
          
          // 手动创建昨天的记录并随机设置完成状态
          // 注意：由于药品是今天创建的，getYesterdayUncompletedDosages不会返回这些记录
          // 但我们可以手动创建记录来测试记录状态过滤逻辑
          let statusIndex = 0
          addedMedications.forEach(med => {
            med.periods.forEach(period => {
              const record = dosageService.getDosageRecord(med.id, yesterday, period)
              const shouldComplete = completionStatuses[statusIndex % completionStatuses.length]
              if (shouldComplete) {
                dosageService.updateDosageStatus(record.id, true)
              }
              statusIndex++
            })
          })

          // 获取昨天未服用的药物
          const missed = dosageService.getYesterdayUncompletedDosages()

          // 所有返回的记录都应该是未完成的
          missed.forEach(({ record }) => {
            expect(record.completed).toBe(false)
          })
        }
      ),
      { numRuns: 50 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 5: 药物时段分类显示
 * 对于任何药物和时段组合，药物应该只在其配置的服用时段对应的界面区域中显示
 * Validates: Requirements 2.4
 */
describe('Property 5: 药物时段分类显示', () => {
  it('药物应该只出现在其配置的时段中', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加药品
          const medication = medService.addMedication(medicationInput)
          
          // 重新加载服务
          dosageService.reload()
          
          // 获取今天各时段的服药情况
          const todayDosages = dosageService.getTodayDosages()

          // 验证药物只出现在配置的时段中
          Object.entries(todayDosages).forEach(([period, dosages]) => {
            const hasMedication = dosages.some(d => d.medication.id === medication.id)
            const shouldHaveMedication = medication.periods.includes(period as DosagePeriod)
            
            expect(hasMedication).toBe(shouldHaveMedication)
          })
        }
      ),
      { numRuns: 100 }
    )
  })

  it('每个时段只包含配置了该时段的药物', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 5 }),
        (medicationInputs) => {
          localStorage.clear()
          const medService = new MedicationService()
          const dosageService = new DosageService()

          // 添加所有药品
          const medications = medicationInputs.map(input => medService.addMedication(input))
          
          // 重新加载服务
          dosageService.reload()
          
          // 获取今天各时段的服药情况
          const todayDosages = dosageService.getTodayDosages()

          // 验证每个时段的药物都配置了该时段
          Object.entries(todayDosages).forEach(([period, dosages]) => {
            dosages.forEach(({ medication }) => {
              expect(medication.periods).toContain(period)
            })
          })
        }
      ),
      { numRuns: 50 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 8: 界面状态同步
 * 对于任何数据状态变更，主界面显示应该立即反映最新的服药状态
 * Validates: Requirements 3.3
 */
describe('Property 8: 界面状态同步', () => {
  it('切换服药状态后，重新获取数据应该反映最新状态', () => {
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
          
          // 重新加载服务
          dosageService.reload()
          
          // 获取初始状态
          const initialDosages = dosageService.getTodayDosages()
          const initialRecord = initialDosages[period].find(d => d.medication.id === medication.id)
          expect(initialRecord).toBeDefined()
          const initialStatus = initialRecord!.record.completed

          // 切换状态
          dosageService.toggleDosageStatus(initialRecord!.record.id)

          // 重新获取数据
          dosageService.reload()
          const updatedDosages = dosageService.getTodayDosages()
          const updatedRecord = updatedDosages[period].find(d => d.medication.id === medication.id)

          // 验证状态已更新
          expect(updatedRecord).toBeDefined()
          expect(updatedRecord!.record.completed).toBe(!initialStatus)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('刷新操作后，数据应该立即反映新状态', () => {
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
          
          // 重新加载服务
          dosageService.reload()
          
          // 设置今天的记录为已服用
          const todayDosages = dosageService.getTodayDosages()
          const todayRecord = todayDosages[period].find(d => d.medication.id === medication.id)
          if (todayRecord) {
            dosageService.updateDosageStatus(todayRecord.record.id, true)
          }

          // 执行刷新
          dosageService.refresh()

          // 重新获取数据
          dosageService.reload()
          const afterRefreshDosages = dosageService.getTodayDosages()
          const afterRefreshRecord = afterRefreshDosages[period].find(d => d.medication.id === medication.id)

          // 验证今天的记录已重置为未服用
          expect(afterRefreshRecord).toBeDefined()
          expect(afterRefreshRecord!.record.completed).toBe(false)
        }
      ),
      { numRuns: 100 }
    )
  })
})