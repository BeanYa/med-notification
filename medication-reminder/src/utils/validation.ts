import { Medication, DosagePeriod, DailyFrequency, DosageUnit, TakingMethod } from '../types'

export interface ValidationResult {
  valid: boolean
  errors: string[]
}

// 验证药品信息完整性
export function validateMedication(medication: Partial<Medication>): ValidationResult {
  const errors: string[] = []

  // 验证必填字段
  if (!medication.name || medication.name.trim() === '') {
    errors.push('药品名称不能为空')
  }

  if (medication.dosage === undefined || medication.dosage === null || medication.dosage <= 0) {
    errors.push('剂量必须大于0')
  }

  if (!medication.unit || !Object.values(DosageUnit).includes(medication.unit)) {
    errors.push('请选择有效的剂量单位')
  }

  if (!medication.dailyFrequency || ![1, 2, 3].includes(medication.dailyFrequency)) {
    errors.push('服用频次必须为1、2或3次/天')
  }

  // 验证频次与时段匹配
  if (medication.dailyFrequency && medication.periods) {
    const frequencyPeriodResult = validateFrequencyPeriodMatch(
      medication.dailyFrequency,
      medication.periods
    )
    if (!frequencyPeriodResult.valid) {
      errors.push(...frequencyPeriodResult.errors)
    }
  } else if (!medication.periods || medication.periods.length === 0) {
    errors.push('请选择服用时段')
  }

  // 验证服用方式（必填，且只能是餐前或餐后）
  if (!medication.takingMethod) {
    errors.push('请选择服用方式')
  } else if (!Object.values(TakingMethod).includes(medication.takingMethod)) {
    errors.push('服用方式只能是餐前或餐后')
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

// 验证频次与时段匹配规则
export function validateFrequencyPeriodMatch(
  frequency: DailyFrequency,
  periods: DosagePeriod[]
): ValidationResult {
  const errors: string[] = []
  const uniquePeriods = [...new Set(periods)]

  // 验证时段有效性
  const validPeriods = uniquePeriods.every(p => Object.values(DosagePeriod).includes(p))
  if (!validPeriods) {
    errors.push('包含无效的服用时段')
    return { valid: false, errors }
  }

  // 验证频次与时段数量匹配
  if (frequency === 1 && uniquePeriods.length !== 1) {
    errors.push('服用频次为1次/天时，只能选择1个时段')
  } else if (frequency === 2 && uniquePeriods.length !== 2) {
    errors.push('服用频次为2次/天时，必须选择2个时段')
  } else if (frequency === 3) {
    // 频次为3时，必须是全部三个时段
    const hasAllPeriods = 
      uniquePeriods.includes(DosagePeriod.BREAKFAST) &&
      uniquePeriods.includes(DosagePeriod.LUNCH) &&
      uniquePeriods.includes(DosagePeriod.DINNER)
    if (!hasAllPeriods || uniquePeriods.length !== 3) {
      errors.push('服用频次为3次/天时，必须选择早、中、晚餐三个时段')
    }
  }

  return {
    valid: errors.length === 0,
    errors
  }
}

// 根据频次获取默认时段
export function getDefaultPeriodsForFrequency(frequency: DailyFrequency): DosagePeriod[] {
  if (frequency === 3) {
    return [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER]
  }
  return []
}

// 检查频次为3时时段是否可编辑
export function isPeriodsEditable(frequency: DailyFrequency): boolean {
  return frequency !== 3
}