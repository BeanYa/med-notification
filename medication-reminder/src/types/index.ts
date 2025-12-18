// 剂量单位
export enum DosageUnit {
  TABLET = 'tablet',    // 片
  GRANULE = 'granule',  // 颗
  GRAM = 'gram',        // 克
  MILLIGRAM = 'mg'      // 毫克
}

// 服用时段
export enum DosagePeriod {
  BREAKFAST = 'breakfast',  // 早餐
  LUNCH = 'lunch',          // 中餐
  DINNER = 'dinner'         // 晚餐
}

// 服用方式
export enum TakingMethod {
  BEFORE_MEAL = 'before_meal',  // 餐前
  AFTER_MEAL = 'after_meal'     // 餐后
}

// 每日频次类型
export type DailyFrequency = 1 | 2 | 3

// 药品接口
export interface Medication {
  id: string
  name: string
  dosage: number
  unit: DosageUnit
  dailyFrequency: DailyFrequency
  periods: DosagePeriod[]
  takingMethod: TakingMethod
  createdAt: string
  updatedAt: string
}

// 服药记录接口
export interface DosageRecord {
  id: string
  medicationId: string
  date: string
  period: DosagePeriod
  completed: boolean
  completedAt?: string
}

// 每日统计接口
export interface DailyStats {
  date: string
  totalDosages: number
  completedDosages: number
  complianceRate: number
  missedMedications: string[]
}

// 应用数据接口
export interface AppData {
  medications: Medication[]
  dosageRecords: DosageRecord[]
  lastCleanup: string
}