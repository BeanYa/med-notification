import { Medication, DosageUnit, DosagePeriod, TakingMethod, DailyFrequency } from '../types'
import { MedicationRepository } from '../repositories/storage'
import { validateMedication, getDefaultPeriodsForFrequency } from '../utils/validation'

export interface MedicationInput {
  name: string
  dosage: number
  unit: DosageUnit
  dailyFrequency: DailyFrequency
  periods: DosagePeriod[]
  takingMethod: TakingMethod
}

export class MedicationService {
  private repository: MedicationRepository

  constructor(repository?: MedicationRepository) {
    this.repository = repository || new MedicationRepository()
  }

  // 获取所有药品
  getAllMedications(): Medication[] {
    return this.repository.getMedications()
  }

  // 根据ID获取药品
  getMedicationById(id: string): Medication | undefined {
    return this.repository.getMedicationById(id)
  }

  // 根据时段获取药品
  getMedicationsByPeriod(period: DosagePeriod): Medication[] {
    return this.repository.getMedications().filter(m => m.periods.includes(period))
  }

  // 添加药品
  addMedication(input: MedicationInput): Medication {
    // 如果频次为3，自动设置所有时段
    const periods = input.dailyFrequency === 3 
      ? getDefaultPeriodsForFrequency(3)
      : input.periods

    const medicationData = {
      ...input,
      periods
    }

    // 验证
    const validation = validateMedication(medicationData)
    if (!validation.valid) {
      throw new Error(validation.errors.join(', '))
    }

    return this.repository.addMedication(medicationData)
  }

  // 更新药品
  updateMedication(id: string, updates: Partial<MedicationInput>): Medication {
    const existing = this.repository.getMedicationById(id)
    if (!existing) {
      throw new Error('药品不存在')
    }

    // 如果更新了频次为3，自动设置所有时段
    let periods = updates.periods ?? existing.periods
    const frequency = updates.dailyFrequency ?? existing.dailyFrequency
    
    if (frequency === 3) {
      periods = getDefaultPeriodsForFrequency(3)
    }

    return this.repository.updateMedication(id, {
      ...updates,
      periods
    })
  }

  // 删除药品
  deleteMedication(id: string): void {
    this.repository.deleteMedication(id)
  }

  // 重新加载数据
  reload(): void {
    this.repository.reload()
  }
}