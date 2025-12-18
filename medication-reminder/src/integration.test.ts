import { describe, it, expect, beforeEach } from 'vitest'
import { MedicationService } from './services/medicationService'
import { DosageService } from './services/dosageService'
import { StatisticsService } from './services/statisticsService'
import { DosageUnit, DosagePeriod, TakingMethod } from './types'
import { getYesterday, getDaysAgo } from './utils/date'

beforeEach(() => {
  localStorage.clear()
})

/**
 * 集成测试：验证完整的用户工作流程
 */
describe('集成测试', () => {
  describe('完整用户工作流程', () => {
    it('添加药品 -> 记录服药 -> 查看统计', () => {
      // 1. 添加药品
      const medService = new MedicationService()
      const medication = medService.addMedication({
        name: '阿司匹林',
        dosage: 100,
        unit: DosageUnit.MILLIGRAM,
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      expect(medication.id).toBeDefined()
      expect(medication.name).toBe('阿司匹林')

      // 2. 记录服药
      const dosageService = new DosageService()
      dosageService.reload()
      
      const todayDosages = dosageService.getTodayDosages()
      expect(todayDosages[DosagePeriod.BREAKFAST].length).toBe(1)
      expect(todayDosages[DosagePeriod.DINNER].length).toBe(1)
      expect(todayDosages[DosagePeriod.LUNCH].length).toBe(0)

      // 标记早餐已服用
      const breakfastRecord = todayDosages[DosagePeriod.BREAKFAST][0].record
      dosageService.updateDosageStatus(breakfastRecord.id, true)

      // 3. 查看统计
      const statsService = new StatisticsService()
      const stats = statsService.getWeeklyStatistics()

      expect(stats.totalDays).toBe(1)
      expect(stats.totalDosages).toBe(2)
      expect(stats.completedDosages).toBe(1)
      expect(stats.complianceRate).toBe(50)
    })

    it('刷新操作应该正确重置状态', () => {
      // 添加药品
      const medService = new MedicationService()
      medService.addMedication({
        name: '维生素C',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()

      // 创建昨天的记录（未服用）
      const yesterday = getYesterday()
      const yesterdayRecord = dosageService.getDosageRecord(
        medService.getAllMedications()[0].id,
        yesterday,
        DosagePeriod.BREAKFAST
      )
      expect(yesterdayRecord.completed).toBe(false)

      // 创建今天的记录并标记为已服用
      const todayDosages = dosageService.getTodayDosages()
      const todayRecord = todayDosages[DosagePeriod.BREAKFAST][0].record
      dosageService.updateDosageStatus(todayRecord.id, true)

      // 执行刷新
      dosageService.refresh()
      dosageService.reload()

      // 验证昨天的记录已标记为已服用
      const updatedYesterdayRecords = dosageService.getRecordsByDate(yesterday)
      expect(updatedYesterdayRecords.every(r => r.completed)).toBe(true)

      // 验证今天的记录已重置为未服用
      const updatedTodayDosages = dosageService.getTodayDosages()
      expect(updatedTodayDosages[DosagePeriod.BREAKFAST][0].record.completed).toBe(false)
    })

    it('删除药品应该同时删除相关记录', () => {
      // 添加药品
      const medService = new MedicationService()
      const medication = medService.addMedication({
        name: '测试药品',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.LUNCH],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      // 创建服药记录
      const dosageService = new DosageService()
      dosageService.reload()
      dosageService.getTodayDosages()

      // 删除药品
      medService.deleteMedication(medication.id)

      // 验证药品已删除
      expect(medService.getMedicationById(medication.id)).toBeUndefined()

      // 验证相关记录也被删除
      dosageService.reload()
      const todayDosages = dosageService.getTodayDosages()
      expect(todayDosages[DosagePeriod.LUNCH].length).toBe(0)
    })
  })

  describe('数据持久化', () => {
    it('应用重启后数据应该保持', () => {
      // 第一次会话
      const medService1 = new MedicationService()
      const medication = medService1.addMedication({
        name: '持久化测试',
        dosage: 50,
        unit: DosageUnit.GRAM,
        dailyFrequency: 3,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      const dosageService1 = new DosageService()
      dosageService1.reload()
      const todayDosages1 = dosageService1.getTodayDosages()
      dosageService1.updateDosageStatus(todayDosages1[DosagePeriod.BREAKFAST][0].record.id, true)

      // 模拟应用重启（创建新的服务实例）
      const medService2 = new MedicationService()
      const dosageService2 = new DosageService()

      // 验证药品数据保持
      const loadedMedication = medService2.getMedicationById(medication.id)
      expect(loadedMedication).toBeDefined()
      expect(loadedMedication!.name).toBe('持久化测试')

      // 验证服药记录保持
      const todayDosages2 = dosageService2.getTodayDosages()
      expect(todayDosages2[DosagePeriod.BREAKFAST][0].record.completed).toBe(true)
    })
  })

  describe('多药品管理工作流', () => {
    it('管理多个不同频次的药品', () => {
      const medService = new MedicationService()
      
      // 添加每日1次药品
      const med1 = medService.addMedication({
        name: '降压药',
        dosage: 5,
        unit: DosageUnit.MILLIGRAM,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      // 添加每日2次药品
      const med2 = medService.addMedication({
        name: '消炎药',
        dosage: 250,
        unit: DosageUnit.MILLIGRAM,
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      // 添加每日3次药品（自动选择所有时段）
      const med3 = medService.addMedication({
        name: '维生素',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 3,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      // 验证药品列表
      const allMeds = medService.getAllMedications()
      expect(allMeds.length).toBe(3)

      // 验证各时段药品分布
      const dosageService = new DosageService()
      dosageService.reload()
      const todayDosages = dosageService.getTodayDosages()

      // 早餐：3个药品
      expect(todayDosages[DosagePeriod.BREAKFAST].length).toBe(3)
      // 中餐：1个药品（维生素）
      expect(todayDosages[DosagePeriod.LUNCH].length).toBe(1)
      // 晚餐：2个药品（消炎药、维生素）
      expect(todayDosages[DosagePeriod.DINNER].length).toBe(2)

      // 验证统计
      const statsService = new StatisticsService()
      const stats = statsService.getWeeklyStatistics()
      expect(stats.totalDosages).toBe(6) // 1+2+3=6
    })

    it('更新药品频次应该影响服药记录', () => {
      const medService = new MedicationService()
      
      // 添加每日1次药品
      const medication = medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()

      // 验证初始状态
      let todayDosages = dosageService.getTodayDosages()
      expect(todayDosages[DosagePeriod.BREAKFAST].length).toBe(1)
      expect(todayDosages[DosagePeriod.LUNCH].length).toBe(0)

      // 更新为每日2次
      medService.updateMedication(medication.id, {
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH]
      })

      dosageService.reload()
      todayDosages = dosageService.getTodayDosages()
      
      // 验证更新后的状态
      expect(todayDosages[DosagePeriod.BREAKFAST].length).toBe(1)
      expect(todayDosages[DosagePeriod.LUNCH].length).toBe(1)
    })
  })

  describe('服药状态切换工作流', () => {
    it('切换服药状态应该正确更新统计', () => {
      const medService = new MedicationService()
      medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 3,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.LUNCH, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()
      const statsService = new StatisticsService()

      // 初始状态：0%完成率
      let stats = statsService.getWeeklyStatistics()
      expect(stats.complianceRate).toBe(0)

      // 标记早餐已服用
      const todayDosages = dosageService.getTodayDosages()
      dosageService.updateDosageStatus(todayDosages[DosagePeriod.BREAKFAST][0].record.id, true)
      
      statsService.reload()
      stats = statsService.getWeeklyStatistics()
      expect(stats.completedDosages).toBe(1)
      expect(Math.round(stats.complianceRate)).toBe(33) // 1/3 ≈ 33%

      // 标记中餐已服用
      dosageService.updateDosageStatus(todayDosages[DosagePeriod.LUNCH][0].record.id, true)
      
      statsService.reload()
      stats = statsService.getWeeklyStatistics()
      expect(stats.completedDosages).toBe(2)
      expect(Math.round(stats.complianceRate)).toBe(67) // 2/3 ≈ 67%

      // 标记晚餐已服用
      dosageService.updateDosageStatus(todayDosages[DosagePeriod.DINNER][0].record.id, true)
      
      statsService.reload()
      stats = statsService.getWeeklyStatistics()
      expect(stats.completedDosages).toBe(3)
      expect(stats.complianceRate).toBe(100) // 3/3 = 100%
    })

    it('toggle操作应该正确切换状态', () => {
      const medService = new MedicationService()
      medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()
      const todayDosages = dosageService.getTodayDosages()
      const record = todayDosages[DosagePeriod.BREAKFAST][0].record

      // 初始状态：未服用
      expect(record.completed).toBe(false)

      // 第一次切换：变为已服用
      let updated = dosageService.toggleDosageStatus(record.id)
      expect(updated.completed).toBe(true)

      // 第二次切换：变回未服用
      updated = dosageService.toggleDosageStatus(record.id)
      expect(updated.completed).toBe(false)
    })
  })

  describe('昨日未服用药物工作流', () => {
    it('昨日未服用药物应该正确显示', () => {
      const medService = new MedicationService()
      medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      // 模拟药品是2天前创建的（这样才会有昨天的记录）
      const twoDaysAgo = getDaysAgo(2)
      const storedData = JSON.parse(localStorage.getItem('medication_reminder_data')!)
      storedData.medications[0].createdAt = `${twoDaysAgo}T00:00:00.000Z`
      localStorage.setItem('medication_reminder_data', JSON.stringify(storedData))

      const dosageService = new DosageService()
      dosageService.reload()

      // 创建昨天的记录
      const yesterday = getYesterday()
      const medication = medService.getAllMedications()[0]
      
      // 获取昨天的记录（自动创建）
      dosageService.getDosageRecord(medication.id, yesterday, DosagePeriod.BREAKFAST)
      dosageService.getDosageRecord(medication.id, yesterday, DosagePeriod.DINNER)

      // 标记早餐已服用，晚餐未服用
      const yesterdayRecords = dosageService.getRecordsByDate(yesterday)
      const breakfastRecord = yesterdayRecords.find(r => r.period === DosagePeriod.BREAKFAST)!
      dosageService.updateDosageStatus(breakfastRecord.id, true)

      // 验证昨日未服用列表
      dosageService.reload()
      const yesterdayMissed = dosageService.getYesterdayUncompletedDosages()
      expect(yesterdayMissed.length).toBe(1)
      expect(yesterdayMissed[0].record.period).toBe(DosagePeriod.DINNER)
    })

    it('刷新后昨日未服用应该清空', () => {
      const medService = new MedicationService()
      medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      // 模拟药品是2天前创建的（这样才会有昨天的记录）
      const twoDaysAgo = getDaysAgo(2)
      const storedData = JSON.parse(localStorage.getItem('medication_reminder_data')!)
      storedData.medications[0].createdAt = `${twoDaysAgo}T00:00:00.000Z`
      localStorage.setItem('medication_reminder_data', JSON.stringify(storedData))

      const dosageService = new DosageService()
      dosageService.reload()

      // 创建昨天的未服用记录
      const yesterday = getYesterday()
      const medication = medService.getAllMedications()[0]
      dosageService.getDosageRecord(medication.id, yesterday, DosagePeriod.BREAKFAST)

      // 验证有未服用记录
      let yesterdayMissed = dosageService.getYesterdayUncompletedDosages()
      expect(yesterdayMissed.length).toBe(1)

      // 执行刷新
      dosageService.refresh()
      dosageService.reload()

      // 验证未服用记录已清空
      yesterdayMissed = dosageService.getYesterdayUncompletedDosages()
      expect(yesterdayMissed.length).toBe(0)
    })

    it('今天新添加的药品不应该出现在昨日未服用列表中', () => {
      // 这个测试验证需求 1.9：新药品不追溯前一天
      const medService = new MedicationService()
      medService.addMedication({
        name: '今天新添加的药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 1,
        periods: [DosagePeriod.BREAKFAST],
        takingMethod: TakingMethod.BEFORE_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()

      // 今天新添加的药品不应该有昨天的未服用记录
      const yesterdayMissed = dosageService.getYesterdayUncompletedDosages()
      expect(yesterdayMissed.length).toBe(0)
    })
  })

  describe('药品属性完整性工作流', () => {
    it('药品应该保留所有属性', () => {
      const medService = new MedicationService()
      
      const medication = medService.addMedication({
        name: '复杂药品',
        dosage: 100,
        unit: DosageUnit.MILLIGRAM,
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      // 验证所有属性
      expect(medication.name).toBe('复杂药品')
      expect(medication.dosage).toBe(100)
      expect(medication.unit).toBe(DosageUnit.MILLIGRAM)
      expect(medication.dailyFrequency).toBe(2)
      expect(medication.periods).toEqual([DosagePeriod.BREAKFAST, DosagePeriod.DINNER])
      expect(medication.takingMethod).toBe(TakingMethod.AFTER_MEAL)
      expect(medication.id).toBeDefined()
      expect(medication.createdAt).toBeDefined()
      expect(medication.updatedAt).toBeDefined()

      // 重新加载后验证
      const medService2 = new MedicationService()
      const loaded = medService2.getMedicationById(medication.id)
      expect(loaded).toBeDefined()
      expect(loaded!.takingMethod).toBe(TakingMethod.AFTER_MEAL)
    })
  })

  describe('统计数据完整性工作流', () => {
    it('统计应该包含所有必要指标', () => {
      const medService = new MedicationService()
      medService.addMedication({
        name: '测试药',
        dosage: 1,
        unit: DosageUnit.TABLET,
        dailyFrequency: 2,
        periods: [DosagePeriod.BREAKFAST, DosagePeriod.DINNER],
        takingMethod: TakingMethod.AFTER_MEAL
      })

      const dosageService = new DosageService()
      dosageService.reload()
      
      // 标记一个已服用
      const todayDosages = dosageService.getTodayDosages()
      dosageService.updateDosageStatus(todayDosages[DosagePeriod.BREAKFAST][0].record.id, true)

      const statsService = new StatisticsService()
      const stats = statsService.getWeeklyStatistics()

      // 验证统计包含所有必要指标
      expect(stats).toHaveProperty('totalDays')
      expect(stats).toHaveProperty('totalDosages')
      expect(stats).toHaveProperty('completedDosages')
      expect(stats).toHaveProperty('missedDosages')
      expect(stats).toHaveProperty('complianceRate')
      expect(stats).toHaveProperty('dailyStats')

      // 验证数值正确
      expect(stats.totalDays).toBe(1)
      expect(stats.totalDosages).toBe(2)
      expect(stats.completedDosages).toBe(1)
      expect(stats.missedDosages).toBe(1)
      expect(stats.complianceRate).toBe(50)
      expect(stats.dailyStats.length).toBe(1)

      // 验证每日统计
      const dailyStat = stats.dailyStats[0]
      expect(dailyStat).toHaveProperty('date')
      expect(dailyStat).toHaveProperty('totalDosages')
      expect(dailyStat).toHaveProperty('completedDosages')
      expect(dailyStat).toHaveProperty('complianceRate')
      expect(dailyStat).toHaveProperty('missedMedications')
      expect(dailyStat.missedMedications.length).toBe(1)
      expect(dailyStat.missedMedications[0]).toBe('测试药')
    })
  })

  describe('错误处理工作流', () => {
    it('添加无效药品应该抛出错误', () => {
      const medService = new MedicationService()
      
      // 缺少必填字段
      expect(() => {
        medService.addMedication({
          name: '',
          dosage: 1,
          unit: DosageUnit.TABLET,
          dailyFrequency: 1,
          periods: [DosagePeriod.BREAKFAST],
          takingMethod: TakingMethod.BEFORE_MEAL
        })
      }).toThrow()

      // 频次与时段不匹配
      expect(() => {
        medService.addMedication({
          name: '测试药',
          dosage: 1,
          unit: DosageUnit.TABLET,
          dailyFrequency: 2,
          periods: [DosagePeriod.BREAKFAST], // 应该有2个时段
          takingMethod: TakingMethod.BEFORE_MEAL
        })
      }).toThrow()
    })

    it('删除不存在的药品应该抛出错误', () => {
      const medService = new MedicationService()
      
      expect(() => {
        medService.deleteMedication('non-existent-id')
      }).toThrow('药品不存在')
    })

    it('更新不存在的药品应该抛出错误', () => {
      const medService = new MedicationService()
      
      expect(() => {
        medService.updateMedication('non-existent-id', { name: '新名称' })
      }).toThrow('药品不存在')
    })
  })
})