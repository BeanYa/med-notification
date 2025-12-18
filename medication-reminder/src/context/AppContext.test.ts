import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { MedicationService } from '../services/medicationService'
import { DosageService } from '../services/dosageService'
import { loadAppData } from '../repositories/storage'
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
 * Feature: medication-reminder, Property 12: 应用启动数据完整性
 * 对于任何应用启动，系统应该能够从本地存储完整加载所有药品信息和有效的服药记录
 * Validates: Requirements 5.4
 */
describe('Property 12: 应用启动数据完整性', () => {
  it('应用启动时应该加载所有保存的药品', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 5 }),
        (medicationInputs) => {
          localStorage.clear()
          
          // 第一次会话：添加药品
          const medService1 = new MedicationService()
          const savedMeds = medicationInputs.map(input => medService1.addMedication(input))

          // 模拟应用重启：创建新的服务实例
          const medService2 = new MedicationService()
          const loadedMeds = medService2.getAllMedications()

          // 验证所有药品都被加载
          expect(loadedMeds.length).toBe(savedMeds.length)
          savedMeds.forEach(saved => {
            const found = loadedMeds.find(m => m.id === saved.id)
            expect(found).toBeDefined()
            expect(found!.name).toBe(saved.name)
            expect(found!.dosage).toBe(saved.dosage)
          })
        }
      ),
      { numRuns: 50 }
    )
  })

  it('应用启动时应该加载所有有效的服药记录', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        (medicationInput) => {
          localStorage.clear()
          
          // 第一次会话：添加药品和服药记录
          const medService1 = new MedicationService()
          const dosageService1 = new DosageService()
          
          const medication = medService1.addMedication(medicationInput)
          dosageService1.reload()
          
          // 创建今天的记录
          const period = medication.periods[0]
          const record = dosageService1.getDosageRecord(medication.id, getToday(), period)
          dosageService1.updateDosageStatus(record.id, true)

          // 模拟应用重启
          const dosageService2 = new DosageService()
          const todayDosages = dosageService2.getTodayDosages()
          
          // 验证记录被加载且状态正确
          const loadedRecord = todayDosages[period].find(d => d.medication.id === medication.id)
          expect(loadedRecord).toBeDefined()
          expect(loadedRecord!.record.completed).toBe(true)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('loadAppData应该返回完整的应用数据结构', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 0, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          
          // 添加一些数据
          const medService = new MedicationService()
          medicationInputs.forEach(input => medService.addMedication(input))

          // 加载数据
          const appData = loadAppData()

          // 验证数据结构完整
          expect(appData).toHaveProperty('medications')
          expect(appData).toHaveProperty('dosageRecords')
          expect(appData).toHaveProperty('lastCleanup')
          expect(Array.isArray(appData.medications)).toBe(true)
          expect(Array.isArray(appData.dosageRecords)).toBe(true)
          expect(typeof appData.lastCleanup).toBe('string')
        }
      ),
      { numRuns: 50 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 13: 数据损坏处理
 * 对于任何损坏或无效的本地存储数据，系统应该能够检测并优雅处理，不影响应用正常运行
 * Validates: Requirements 5.5
 */
describe('Property 13: 数据损坏处理', () => {
  it('当localStorage包含无效JSON时，应该返回默认数据', () => {
    fc.assert(
      fc.property(
        fc.string().filter(s => {
          try { JSON.parse(s); return false } catch { return true }
        }),
        (invalidJson) => {
          localStorage.clear()
          localStorage.setItem('medication_reminder_data', invalidJson)

          // 加载数据应该不会抛出错误
          const appData = loadAppData()

          // 应该返回默认数据结构
          expect(appData).toHaveProperty('medications')
          expect(appData).toHaveProperty('dosageRecords')
          expect(Array.isArray(appData.medications)).toBe(true)
          expect(Array.isArray(appData.dosageRecords)).toBe(true)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('当localStorage包含无效数据结构时，应该返回默认数据', () => {
    fc.assert(
      fc.property(
        fc.oneof(
          fc.constant('null'),
          fc.constant('[]'),
          fc.constant('{}'),
          fc.constant('{"medications": "not an array"}'),
          fc.constant('{"dosageRecords": 123}')
        ),
        (invalidData) => {
          localStorage.clear()
          localStorage.setItem('medication_reminder_data', invalidData)

          // 加载数据应该不会抛出错误
          const appData = loadAppData()

          // 应该返回有效的数据结构
          expect(Array.isArray(appData.medications)).toBe(true)
          expect(Array.isArray(appData.dosageRecords)).toBe(true)
        }
      ),
      { numRuns: 50 }
    )
  })

  it('当localStorage为空时，应该返回默认数据', () => {
    localStorage.clear()
    
    const appData = loadAppData()

    expect(appData.medications).toEqual([])
    expect(appData.dosageRecords).toEqual([])
    expect(typeof appData.lastCleanup).toBe('string')
  })

  it('服务在数据损坏时应该能正常初始化', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 100 }),
        (randomData) => {
          localStorage.clear()
          localStorage.setItem('medication_reminder_data', randomData)

          // 创建服务不应该抛出错误
          let error: Error | null = null
          try {
            const medService = new MedicationService()
            // 初始化DosageService以确保不会抛出错误
            new DosageService()
            
            // 服务应该能正常工作
            expect(medService.getAllMedications()).toEqual([])
          } catch (e) {
            error = e as Error
          }

          expect(error).toBeNull()
        }
      ),
      { numRuns: 50 }
    )
  })
})