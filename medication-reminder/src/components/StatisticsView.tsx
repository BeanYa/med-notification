import { useState, useEffect } from 'react'
import { StatisticsService, OverallStats } from '../services/statisticsService'
import './StatisticsView.css'

export function StatisticsView() {
  const [statsService] = useState(() => new StatisticsService())
  const [stats, setStats] = useState<OverallStats | null>(null)

  useEffect(() => {
    statsService.reload()
    setStats(statsService.getWeeklyStatistics())
  }, [statsService])

  if (!stats) {
    return <div className="stats-loading">加载中...</div>
  }

  if (stats.totalDays === 0) {
    return (
      <div className="stats-empty">
        <p>📊 暂无统计数据</p>
        <p className="hint">开始记录服药情况后，这里将显示您的服药统计</p>
      </div>
    )
  }

  return (
    <div className="statistics-view">
      <div className="stats-summary">
        <div className="stat-card">
          <span className="stat-value">{stats.totalDays}</span>
          <span className="stat-label">统计天数</span>
        </div>
        <div className="stat-card highlight">
          <span className="stat-value">{stats.complianceRate.toFixed(1)}%</span>
          <span className="stat-label">服药完成率</span>
        </div>
        <div className="stat-card">
          <span className="stat-value">{stats.completedDosages}/{stats.totalDosages}</span>
          <span className="stat-label">已服用/总计</span>
        </div>
        <div className="stat-card warning">
          <span className="stat-value">{stats.missedDosages}</span>
          <span className="stat-label">未服用次数</span>
        </div>
      </div>

      <div className="daily-stats">
        <h3>每日详情</h3>
        {stats.dailyStats.length === 0 ? (
          <p className="no-data">暂无每日数据</p>
        ) : (
          <ul className="daily-list">
            {stats.dailyStats.map(day => (
              <li key={day.date} className="daily-item">
                <div className="daily-date">{formatDate(day.date)}</div>
                <div className="daily-progress">
                  <div 
                    className="progress-bar"
                    style={{ width: `${day.complianceRate}%` }}
                  />
                </div>
                <div className="daily-rate">{day.complianceRate.toFixed(0)}%</div>
                <div className="daily-count">
                  {day.completedDosages}/{day.totalDosages}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function formatDate(dateStr: string): string {
  const [year, month, day] = dateStr.split('-')
  return `${month}月${day}日`
}