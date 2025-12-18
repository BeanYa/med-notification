import { DosageRecord, DosagePeriod, Medication } from '../types'
import { DosageRecordRepository, MedicationRepository } from '../repositories/storage'
import { getToday, getYesterday } from '../utils/date'

export interface DosageWithMedication {
  record: DosageRecord
  medication: Medication
}

export class DosageService {
  private recordRepository: DosageRecordRepository
  private medicationRepository: MedicationRepository

  constructor(
    recordRepository?: DosageRecordRepository,
    medicationRepository?: MedicationRepository
  ) {
    this.recordRepository = recordRepository || new DosageRecordRepository()
    this.medicationRepository = medicationRepository || new MedicationRepository()
  }

  // 获取指定日期和时段的服药记录（带药品信息）
  // 注意：只为在指定日期之前或当天创建的药品返回记录，新药品不追溯历史日期
  getDosagesForPeriod(date: string, period: DosagePeriod): DosageWithMedication[] {
    const medications = this.medicationRepository.getMedications()
      .filter(m => m.periods.includes(period))
      .filter(m => {
        // 只包含在指定日期当天或之前创建的药品
        const createdDate = m.createdAt.split('T')[0]
        return createdDate <= date
      })

    return medications.map(medication => {
      const record = this.recordRepository.getOrCreateRecord(medication.id, date, period)
      return { record, medication }
    })
  }

  // 获取今天各时段的服药情况
  getTodayDosages(): Record<DosagePeriod, DosageWithMedication[]> {
    const today = getToday()
    return {
      [DosagePeriod.BREAKFAST]: this.getDosagesForPeriod(today, DosagePeriod.BREAKFAST),
      [DosagePeriod.LUNCH]: this.getDosagesForPeriod(today, DosagePeriod.LUNCH),
      [DosagePeriod.DINNER]: this.getDosagesForPeriod(today, DosagePeriod.DINNER)
    }
  }

  // 获取昨天未服用的药物
  // 注意：只返回在今天之前创建的药品的昨天记录，新添加的药品不追溯前一天
  getYesterdayUncompletedDosages(): DosageWithMedication[] {
    const yesterday = getYesterday()
    const today = getToday()
    const medications = this.medicationRepository.getMedications()
    const result: DosageWithMedication[] = []

    medications.forEach(medication => {
      // 只处理在今天之前创建的药品（不为今天新添加的药品创建昨天的记录）
      const createdDate = medication.createdAt.split('T')[0] // 获取日期部分 YYYY-MM-DD
      if (createdDate >= today) {
        // 药品是今天创建的，不追溯前一天
        return
      }

      medication.periods.forEach(period => {
        const record = this.recordRepository.getOrCreateRecord(medication.id, yesterday, period)
        if (!record.completed) {
          result.push({ record, medication })
        }
      })
    })

    return result
  }

  // 切换服药状态
  toggleDosageStatus(recordId: string): DosageRecord {
    return this.recordRepository.toggleRecordStatus(recordId)
  }

  // 更新服药状态
  updateDosageStatus(recordId: string, completed: boolean): DosageRecord {
    return this.recordRepository.updateRecordStatus(recordId, completed)
  }

  // 获取服药记录
  getDosageRecord(medicationId: string, date: string, period: DosagePeriod): DosageRecord {
    return this.recordRepository.getOrCreateRecord(medicationId, date, period)
  }

  // 刷新操作：将昨天未服用标记为已服用，今天重置为未服用
  refresh(): void {
    const yesterday = getYesterday()
    const today = getToday()

    // 将昨天所有未服用的标记为已服用
    this.recordRepository.markAllCompletedForDate(yesterday)

    // 将今天所有记录重置为未服用
    this.recordRepository.resetAllForDate(today)
  }

  // 获取指定日期的所有服药记录
  getRecordsByDate(date: string): DosageRecord[] {
    return this.recordRepository.getRecordsByDate(date)
  }

  // 重新加载数据
  reload(): void {
    this.recordRepository.reload()
    this.medicationRepository.reload()
  }
}