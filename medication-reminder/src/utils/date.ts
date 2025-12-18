// 日期工具函数

// 获取日期字符串 (YYYY-MM-DD)
export function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 解析日期字符串
export function parseDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number)
  return new Date(year, month - 1, day)
}

// 获取今天的日期字符串
export function getToday(): string {
  return formatDate(new Date())
}

// 获取昨天的日期字符串
export function getYesterday(): string {
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  return formatDate(yesterday)
}

// 获取N天前的日期字符串
export function getDaysAgo(days: number): string {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return formatDate(date)
}

// 判断日期是否在指定天数内
export function isWithinDays(dateStr: string, days: number): boolean {
  const date = parseDate(dateStr)
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)
  cutoff.setHours(0, 0, 0, 0)
  return date >= cutoff
}

// 生成唯一ID
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

// 获取当前时间戳字符串
export function getCurrentTimestamp(): string {
  return new Date().toISOString()
}