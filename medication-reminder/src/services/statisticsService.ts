import { DailyStats, DosagePeriod } from '../types'
import { DosageRecordRepository, MedicationRepository } from '../repositories/storage'
import { formatDate, getDaysAgo } from '../utils/date'

export interface OverallStats {
  totalDays: number
  totalDosages: number
  completedDosages: number
  missedDosages: number
  complianceRate: number
  dailyStats: DailyStats[]
}

export class StatisticsService {
  private recordRepository: DosageRecordRepository
  private medicationRepository: MedicationRepository

  constructor(
    recordRepository?: DosageRecordRepository,
    medicationRepository?: MedicationRepository
  ) {
    this.recordRepository = recordRepository || new DosageRecordRepository()
    this.medicationRepository = medicationRepository || new MedicationRepository()
  }

  // 获取指定天数的统计数据
  getStatistics(days: number = 7): OverallStats {
    const dailyStats: DailyStats[] = []
    let totalDosages = 0
    let completedDosages = 0
    let actualDays = 0

    const medications = this.medicationRepository.getMedications()

    // 遍历每一天
    for (let i = 0; i < days; i++) {
      const date = getDaysAgo(i)
      const records = this.recordRepository.getRecordsByDate(date)

      // 如果这一天没有记录，跳过
      if (records.length === 0) continue

      actualDays++
      const dayTotal = records.length
      const dayCompleted = records.filter(r => r.completed).length
      const dayMissed = records.filter(r => !r.completed)
        .map(r => {
          const med = medications.find(m => m.id === r.medicationId)
          return med ? med.name : '未知药品'
        })

      dailyStats.push({
        date,
        totalDosages: dayTotal,
        completedDosages: dayCompleted,
        complianceRate: dayTotal > 0 ? (dayCompleted / dayTotal) * 100 : 0,
        missedMedications: dayMissed
      })

      totalDosages += dayTotal
      completedDosages += dayCompleted
    }

    return {
      totalDays: actualDays,
      totalDosages,
      completedDosages,
      missedDosages: totalDosages - completedDosages,
      complianceRate: totalDosages > 0 ? (completedDosages / totalDosages) * 100 : 0,
      dailyStats
    }
  }

  // 获取7天统计数据
  getWeeklyStatistics(): OverallStats {
    return this.getStatistics(7)
  }

  // 获取指定日期的统计
  getDailyStats(date: string): DailyStats {
    const records = this.recordRepository.getRecordsByDate(date)
    const medications = this.medicationRepository.getMedications()

    const totalDosages = records.length
    const completedDosages = records.filter(r => r.completed).length
    const missedMedications = records
      .filter(r => !r.completed)
      .map(r => {
        const med = medications.find(m => m.id === r.medicationId)
        return med ? med.name : '未知药品'
      })

    return {
      date,
      totalDosages,
      completedDosages,
      complianceRate: totalDosages > 0 ? (completedDosages / totalDosages) * 100 : 0,
      missedMedications
    }
  }

  // 重新加载数据
  reload(): void {
    this.recordRepository.reload()
    this.medicationRepository.reload()
  }
}