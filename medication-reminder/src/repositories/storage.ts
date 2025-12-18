import { AppData, Medication, DosageRecord } from '../types'
import { generateId, getCurrentTimestamp, getToday, isWithinDays } from '../utils/date'
import { validateMedication } from '../utils/validation'

const STORAGE_KEY = 'medication_reminder_data'
const DATA_RETENTION_DAYS = 7

// 获取默认应用数据
function getDefaultAppData(): AppData {
  return {
    medications: [],
    dosageRecords: [],
    lastCleanup: getToday()
  }
}

// 验证数据结构完整性
function isValidAppData(data: unknown): data is AppData {
  if (!data || typeof data !== 'object') return false
  const d = data as Record<string, unknown>
  return (
    Array.isArray(d.medications) &&
    Array.isArray(d.dosageRecords) &&
    typeof d.lastCleanup === 'string'
  )
}

// 从LocalStorage加载数据
export function loadAppData(): AppData {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return getDefaultAppData()
    
    const parsed = JSON.parse(stored)
    if (!isValidAppData(parsed)) {
      console.warn('Invalid data structure, resetting to default')
      return getDefaultAppData()
    }
    return parsed
  } catch (error) {
    console.error('Failed to load data:', error)
    return getDefaultAppData()
  }
}

// 保存数据到LocalStorage
export function saveAppData(data: AppData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
  } catch (error) {
    console.error('Failed to save data:', error)
    throw new Error('保存数据失败')
  }
}

// 清理过期数据（保留7天内的记录）
export function cleanupOldRecords(data: AppData): AppData {
  const cleanedRecords = data.dosageRecords.filter(record => 
    isWithinDays(record.date, DATA_RETENTION_DAYS)
  )
  return {
    ...data,
    dosageRecords: cleanedRecords,
    lastCleanup: getToday()
  }
}

// 药品仓储类
export class MedicationRepository {
  private data: AppData

  constructor() {
    this.data = loadAppData()
    // 启动时清理过期数据
    this.data = cleanupOldRecords(this.data)
    saveAppData(this.data)
  }

  // 获取所有药品
  getMedications(): Medication[] {
    return [...this.data.medications]
  }

  // 根据ID获取药品
  getMedicationById(id: string): Medication | undefined {
    return this.data.medications.find(m => m.id === id)
  }

  // 添加药品
  addMedication(medication: Omit<Medication, 'id' | 'createdAt' | 'updatedAt'>): Medication {
    const newMedication: Medication = {
      ...medication,
      id: generateId(),
      createdAt: getCurrentTimestamp(),
      updatedAt: getCurrentTimestamp()
    }

    const validation = validateMedication(newMedication)
    if (!validation.valid) {
      throw new Error(validation.errors.join(', '))
    }

    this.data.medications.push(newMedication)
    saveAppData(this.data)
    return newMedication
  }

  // 更新药品
  updateMedication(id: string, updates: Partial<Omit<Medication, 'id' | 'createdAt'>>): Medication {
    const index = this.data.medications.findIndex(m => m.id === id)
    if (index === -1) {
      throw new Error('药品不存在')
    }

    const updated: Medication = {
      ...this.data.medications[index],
      ...updates,
      updatedAt: getCurrentTimestamp()
    }

    const validation = validateMedication(updated)
    if (!validation.valid) {
      throw new Error(validation.errors.join(', '))
    }

    this.data.medications[index] = updated
    saveAppData(this.data)
    return updated
  }

  // 删除药品
  deleteMedication(id: string): void {
    const index = this.data.medications.findIndex(m => m.id === id)
    if (index === -1) {
      throw new Error('药品不存在')
    }

    this.data.medications.splice(index, 1)
    // 同时删除相关的服药记录
    this.data.dosageRecords = this.data.dosageRecords.filter(r => r.medicationId !== id)
    saveAppData(this.data)
  }

  // 重新加载数据
  reload(): void {
    this.data = loadAppData()
  }
}

// 服药记录仓储类
export class DosageRecordRepository {
  private data: AppData

  constructor() {
    this.data = loadAppData()
  }

  // 获取所有服药记录
  getRecords(): DosageRecord[] {
    return [...this.data.dosageRecords]
  }

  // 获取指定日期的服药记录
  getRecordsByDate(date: string): DosageRecord[] {
    return this.data.dosageRecords.filter(r => r.date === date)
  }

  // 获取指定药品的服药记录
  getRecordsByMedication(medicationId: string): DosageRecord[] {
    return this.data.dosageRecords.filter(r => r.medicationId === medicationId)
  }

  // 获取或创建服药记录
  getOrCreateRecord(medicationId: string, date: string, period: string): DosageRecord {
    let record = this.data.dosageRecords.find(
      r => r.medicationId === medicationId && r.date === date && r.period === period
    )

    if (!record) {
      record = {
        id: generateId(),
        medicationId,
        date,
        period: period as DosageRecord['period'],
        completed: false
      }
      this.data.dosageRecords.push(record)
      saveAppData(this.data)
    }

    return record
  }

  // 更新服药状态
  updateRecordStatus(id: string, completed: boolean): DosageRecord {
    const index = this.data.dosageRecords.findIndex(r => r.id === id)
    if (index === -1) {
      throw new Error('记录不存在')
    }

    this.data.dosageRecords[index] = {
      ...this.data.dosageRecords[index],
      completed,
      completedAt: completed ? getCurrentTimestamp() : undefined
    }
    saveAppData(this.data)
    return this.data.dosageRecords[index]
  }

  // 切换服药状态
  toggleRecordStatus(id: string): DosageRecord {
    const record = this.data.dosageRecords.find(r => r.id === id)
    if (!record) {
      throw new Error('记录不存在')
    }
    return this.updateRecordStatus(id, !record.completed)
  }

  // 批量更新指定日期的所有记录为已完成
  markAllCompletedForDate(date: string): void {
    this.data.dosageRecords.forEach((record, index) => {
      if (record.date === date && !record.completed) {
        this.data.dosageRecords[index] = {
          ...record,
          completed: true,
          completedAt: getCurrentTimestamp()
        }
      }
    })
    saveAppData(this.data)
  }

  // 重置指定日期的所有记录为未完成
  resetAllForDate(date: string): void {
    this.data.dosageRecords.forEach((record, index) => {
      if (record.date === date) {
        this.data.dosageRecords[index] = {
          ...record,
          completed: false,
          completedAt: undefined
        }
      }
    })
    saveAppData(this.data)
  }

  // 获取指定日期未完成的记录
  getUncompletedRecords(date: string): DosageRecord[] {
    return this.data.dosageRecords.filter(r => r.date === date && !r.completed)
  }

  // 清理过期数据
  cleanup(): void {
    this.data = cleanupOldRecords(this.data)
    saveAppData(this.data)
  }

  // 重新加载数据
  reload(): void {
    this.data = loadAppData()
  }
}