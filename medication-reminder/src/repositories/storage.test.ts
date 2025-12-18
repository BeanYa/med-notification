import { describe, it, expect, beforeEach } from 'vitest'
import * as fc from 'fast-check'
import { MedicationRepository, DosageRecordRepository, cleanupOldRecords } from './storage'
import { DosageUnit, DosagePeriod, DailyFrequency, Medication, TakingMethod } from '../types'

// 清理localStorage
beforeEach(() => {
  localStorage.clear()
})

// 生成有效药品输入的arbitrary
const validMedicationInputArb = fc.record({
  name: fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
  dosage: fc.integer({ min: 1, max: 1000 }),
  unit: fc.constantFrom(...Object.values(DosageUnit)),
  dailyFrequency: fc.constantFrom(1, 2, 3) as fc.Arbitrary<DailyFrequency>,
  takingMethod: fc.constantFrom(...Object.values(TakingMethod))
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
 * Feature: medication-reminder, Property 3: 药品数据持久化往返
 * 对于任何有效的药品对象，保存到本地存储后再读取应该得到相同的药品信息
 * Validates: Requirements 1.5
 */
describe('Property 3: 药品数据持久化往返', () => {
  it('保存药品后再读取应该得到相同的药品信息', () => {
    fc.assert(
      fc.property(validMedicationInputArb, (medicationInput) => {
        localStorage.clear()
        const repo = new MedicationRepository()
        
        // 添加药品
        const saved = repo.addMedication(medicationInput)
        
        // 创建新的仓储实例（模拟重新加载）
        const newRepo = new MedicationRepository()
        const loaded = newRepo.getMedicationById(saved.id)
        
        // 验证核心字段相同
        expect(loaded).toBeDefined()
        expect(loaded!.name).toBe(medicationInput.name)
        expect(loaded!.dosage).toBe(medicationInput.dosage)
        expect(loaded!.unit).toBe(medicationInput.unit)
        expect(loaded!.dailyFrequency).toBe(medicationInput.dailyFrequency)
        expect(loaded!.periods).toEqual(expect.arrayContaining(medicationInput.periods))
        expect(loaded!.periods.length).toBe(medicationInput.periods.length)
      }),
      { numRuns: 100 }
    )
  })

  it('多个药品保存后都能正确读取', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 5 }),
        (medicationInputs) => {
          localStorage.clear()
          const repo = new MedicationRepository()
          
          // 添加所有药品
          const savedMeds = medicationInputs.map(input => repo.addMedication(input))
          
          // 创建新的仓储实例
          const newRepo = new MedicationRepository()
          const loadedMeds = newRepo.getMedications()
          
          // 验证数量相同
          expect(loadedMeds.length).toBe(savedMeds.length)
          
          // 验证每个药品都能找到
          savedMeds.forEach(saved => {
            const found = loadedMeds.find(m => m.id === saved.id)
            expect(found).toBeDefined()
            expect(found!.name).toBe(saved.name)
          })
        }
      ),
      { numRuns: 50 }
    )
  })

  it('更新药品后再读取应该得到更新后的信息', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        fc.string({ minLength: 1, maxLength: 50 }).filter(s => s.trim().length > 0),
        (medicationInput, newName) => {
          localStorage.clear()
          const repo = new MedicationRepository()
          
          // 添加药品
          const saved = repo.addMedication(medicationInput)
          
          // 更新药品
          repo.updateMedication(saved.id, { name: newName })
          
          // 创建新的仓储实例
          const newRepo = new MedicationRepository()
          const loaded = newRepo.getMedicationById(saved.id)
          
          // 验证名称已更新
          expect(loaded).toBeDefined()
          expect(loaded!.name).toBe(newName)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('删除药品后再读取应该找不到', () => {
    fc.assert(
      fc.property(validMedicationInputArb, (medicationInput) => {
        localStorage.clear()
        const repo = new MedicationRepository()
        
        // 添加药品
        const saved = repo.addMedication(medicationInput)
        
        // 删除药品
        repo.deleteMedication(saved.id)
        
        // 创建新的仓储实例
        const newRepo = new MedicationRepository()
        const loaded = newRepo.getMedicationById(saved.id)
        
        // 验证药品已删除
        expect(loaded).toBeUndefined()
      }),
      { numRuns: 100 }
    )
  })
})


/**
 * Feature: medication-reminder, Property 10: 数据修改即时持久化
 * 对于任何用户数据修改操作（添加药品、更改服药状态等），更改应该立即保存到本地存储
 * Validates: Requirements 5.1
 */
describe('Property 10: 数据修改即时持久化', () => {
  it('添加药品后立即持久化到localStorage', () => {
    fc.assert(
      fc.property(validMedicationInputArb, (medicationInput) => {
        localStorage.clear()
        const repo = new MedicationRepository()
        
        // 添加药品
        const saved = repo.addMedication(medicationInput)
        
        // 直接从localStorage读取验证
        const rawData = localStorage.getItem('medication_reminder_data')
        expect(rawData).not.toBeNull()
        
        const parsed = JSON.parse(rawData!)
        const found = parsed.medications.find((m: Medication) => m.id === saved.id)
        expect(found).toBeDefined()
        expect(found.name).toBe(medicationInput.name)
      }),
      { numRuns: 100 }
    )
  })

  it('更新药品后立即持久化到localStorage', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        fc.integer({ min: 1, max: 500 }),
        (medicationInput, newDosage) => {
          localStorage.clear()
          const repo = new MedicationRepository()
          
          // 添加药品
          const saved = repo.addMedication(medicationInput)
          
          // 更新药品
          repo.updateMedication(saved.id, { dosage: newDosage })
          
          // 直接从localStorage读取验证
          const rawData = localStorage.getItem('medication_reminder_data')
          const parsed = JSON.parse(rawData!)
          const found = parsed.medications.find((m: Medication) => m.id === saved.id)
          
          expect(found.dosage).toBe(newDosage)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('删除药品后立即从localStorage移除', () => {
    fc.assert(
      fc.property(validMedicationInputArb, (medicationInput) => {
        localStorage.clear()
        const repo = new MedicationRepository()
        
        // 添加药品
        const saved = repo.addMedication(medicationInput)
        
        // 验证已添加
        let rawData = localStorage.getItem('medication_reminder_data')
        let parsed = JSON.parse(rawData!)
        expect(parsed.medications.some((m: Medication) => m.id === saved.id)).toBe(true)
        
        // 删除药品
        repo.deleteMedication(saved.id)
        
        // 验证已删除
        rawData = localStorage.getItem('medication_reminder_data')
        parsed = JSON.parse(rawData!)
        expect(parsed.medications.some((m: Medication) => m.id === saved.id)).toBe(false)
      }),
      { numRuns: 100 }
    )
  })

  it('更新服药记录状态后立即持久化', () => {
    fc.assert(
      fc.property(
        validMedicationInputArb,
        fc.constantFrom(...Object.values(DosagePeriod)),
        (medicationInput, period) => {
          localStorage.clear()
          const medRepo = new MedicationRepository()
          const recordRepo = new DosageRecordRepository()
          
          // 添加药品
          const saved = medRepo.addMedication(medicationInput)
          
          // 创建服药记录
          const record = recordRepo.getOrCreateRecord(saved.id, '2024-01-15', period)
          
          // 更新状态
          recordRepo.updateRecordStatus(record.id, true)
          
          // 直接从localStorage读取验证
          const rawData = localStorage.getItem('medication_reminder_data')
          const parsed = JSON.parse(rawData!)
          const found = parsed.dosageRecords.find((r: { id: string }) => r.id === record.id)
          
          expect(found).toBeDefined()
          expect(found.completed).toBe(true)
        }
      ),
      { numRuns: 100 }
    )
  })
})


import { AppData, DosageRecord } from '../types'

/**
 * Feature: medication-reminder, Property 11: 7天数据窗口维护
 * 对于任何数据保存操作，系统应该自动维护7天的数据窗口，删除超过7天的旧记录
 * Validates: Requirements 5.2, 5.3
 */
describe('Property 11: 7天数据窗口维护', () => {
  // 生成日期字符串的辅助函数
  const generateDateString = (daysAgo: number): string => {
    const date = new Date()
    date.setDate(date.getDate() - daysAgo)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  // 生成服药记录的arbitrary
  const dosageRecordArb = (daysAgo: number) => fc.record({
    id: fc.uuid(),
    medicationId: fc.uuid(),
    date: fc.constant(generateDateString(daysAgo)),
    period: fc.constantFrom(DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER),
    completed: fc.boolean()
  })

  it('7天内的记录应该被保留', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 6 }),
        fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
        (daysAgo, medicationIds) => {
          const records: DosageRecord[] = medicationIds.map((id, index) => ({
            id: `record-${index}`,
            medicationId: id,
            date: generateDateString(daysAgo),
            period: DosagePeriod.BREAKFAST,
            completed: false
          }))

          const appData: AppData = {
            medications: [],
            dosageRecords: records,
            lastCleanup: generateDateString(1)
          }

          const cleaned = cleanupOldRecords(appData)
          
          // 所有记录都应该被保留
          expect(cleaned.dosageRecords.length).toBe(records.length)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('超过7天的记录应该被删除', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 8, max: 30 }),
        fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
        (daysAgo, medicationIds) => {
          const records: DosageRecord[] = medicationIds.map((id, index) => ({
            id: `record-${index}`,
            medicationId: id,
            date: generateDateString(daysAgo),
            period: DosagePeriod.BREAKFAST,
            completed: false
          }))

          const appData: AppData = {
            medications: [],
            dosageRecords: records,
            lastCleanup: generateDateString(1)
          }

          const cleaned = cleanupOldRecords(appData)
          
          // 所有记录都应该被删除
          expect(cleaned.dosageRecords.length).toBe(0)
        }
      ),
      { numRuns: 100 }
    )
  })

  it('混合新旧记录时只保留7天内的记录', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 6 }),
        fc.integer({ min: 8, max: 30 }),
        (recentDays, oldDays) => {
          const recentRecord: DosageRecord = {
            id: 'recent-record',
            medicationId: 'med-1',
            date: generateDateString(recentDays),
            period: DosagePeriod.BREAKFAST,
            completed: true
          }

          const oldRecord: DosageRecord = {
            id: 'old-record',
            medicationId: 'med-1',
            date: generateDateString(oldDays),
            period: DosagePeriod.LUNCH,
            completed: true
          }

          const appData: AppData = {
            medications: [],
            dosageRecords: [recentRecord, oldRecord],
            lastCleanup: generateDateString(1)
          }

          const cleaned = cleanupOldRecords(appData)
          
          // 只有新记录被保留
          expect(cleaned.dosageRecords.length).toBe(1)
          expect(cleaned.dosageRecords[0].id).toBe('recent-record')
        }
      ),
      { numRuns: 100 }
    )
  })

  it('清理操作不影响药品数据', () => {
    fc.assert(
      fc.property(
        fc.array(validMedicationInputArb, { minLength: 1, maxLength: 3 }),
        (medicationInputs) => {
          localStorage.clear()
          const repo = new MedicationRepository()
          
          // 添加药品
          const savedMeds = medicationInputs.map(input => repo.addMedication(input))
          
          // 手动添加一些旧记录
          const rawData = localStorage.getItem('medication_reminder_data')
          const parsed = JSON.parse(rawData!)
          parsed.dosageRecords.push({
            id: 'old-record',
            medicationId: savedMeds[0].id,
            date: generateDateString(10), // 10天前
            period: DosagePeriod.BREAKFAST,
            completed: true
          })
          localStorage.setItem('medication_reminder_data', JSON.stringify(parsed))
          
          // 创建新仓储（会触发清理）
          const newRepo = new MedicationRepository()
          const loadedMeds = newRepo.getMedications()
          
          // 药品数量应该不变
          expect(loadedMeds.length).toBe(savedMeds.length)
        }
      ),
      { numRuns: 50 }
    )
  })
})