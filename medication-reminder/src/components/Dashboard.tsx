import { useState, useEffect, useCallback, useRef } from 'react'
import { DosagePeriod, DosageUnit } from '../types'
import { DosageService, DosageWithMedication } from '../services/dosageService'
import { MedicationService } from '../services/medicationService'
import { MealPeriodCard } from './MealPeriodCard'
import { PreviousDayMissed } from './PreviousDayMissed'
import { MedicationForm, MedicationFormData } from './MedicationForm'
import { StatisticsView } from './StatisticsView'
import './Dashboard.css'

const unitLabels: Record<DosageUnit, string> = {
  [DosageUnit.TABLET]: '片',
  [DosageUnit.GRANULE]: '颗',
  [DosageUnit.GRAM]: '克',
  [DosageUnit.MILLIGRAM]: '毫克'
}

type ToastType = 'success' | 'error' | 'info'

interface Toast {
  id: number
  message: string
  type: ToastType
}

export function Dashboard() {
  const [dosageService] = useState(() => new DosageService())
  const [medicationService] = useState(() => new MedicationService())
  
  const [todayDosages, setTodayDosages] = useState<Record<DosagePeriod, DosageWithMedication[]>>({
    [DosagePeriod.BREAKFAST]: [],
    [DosagePeriod.LUNCH]: [],
    [DosagePeriod.DINNER]: []
  })
  const [yesterdayMissed, setYesterdayMissed] = useState<DosageWithMedication[]>([])
  const [showForm, setShowForm] = useState(false)
  const [activeTab, setActiveTab] = useState<'home' | 'medications' | 'stats'>('home')
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const toastIdRef = useRef(0)

  const showToast = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++toastIdRef.current
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id))
    }, 3000)
  }, [])

  const loadData = useCallback(() => {
    dosageService.reload()
    medicationService.reload()
    setTodayDosages(dosageService.getTodayDosages())
    setYesterdayMissed(dosageService.getYesterdayUncompletedDosages())
  }, [dosageService, medicationService])

  useEffect(() => {
    setIsLoading(true)
    // Simulate minimum loading time for smooth UX
    const timer = setTimeout(() => {
      loadData()
      setIsLoading(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [loadData])

  const handleToggle = (recordId: string) => {
    dosageService.toggleDosageStatus(recordId)
    loadData()
    showToast('服药状态已更新', 'success')
  }

  const handleRefresh = () => {
    if (confirm('确定要刷新吗？这将把昨天未服用的药物标记为已服用，并重置今天的服药状态。')) {
      setIsRefreshing(true)
      setTimeout(() => {
        dosageService.refresh()
        loadData()
        setIsRefreshing(false)
        showToast('已刷新服药状态', 'success')
      }, 500)
    }
  }

  const handleAddMedication = (data: MedicationFormData) => {
    medicationService.addMedication(data)
    setShowForm(false)
    loadData()
    showToast('药品添加成功', 'success')
  }

  const handleDeleteMedication = (id: string) => {
    if (confirm('确定要删除这个药品吗？')) {
      medicationService.deleteMedication(id)
      loadData()
      showToast('药品已删除', 'info')
    }
  }

  const medications = medicationService.getAllMedications()

  if (isLoading) {
    return (
      <div className="dashboard">
        <div className="loading-container">
          <div className="loading-spinner dark" />
          <p>加载中...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1>💊 用药提醒</h1>
        <button 
          className={`refresh-btn ${isRefreshing ? 'refreshing' : ''}`} 
          onClick={handleRefresh} 
          title="刷新"
          disabled={isRefreshing}
        >
          {isRefreshing ? (
            <>
              <span className="loading-spinner" />
              刷新中
            </>
          ) : (
            '🔄 刷新'
          )}
        </button>
      </header>

      <nav className="dashboard-nav">
        <button 
          className={`nav-btn ${activeTab === 'home' ? 'active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          🏠 今日
        </button>
        <button 
          className={`nav-btn ${activeTab === 'medications' ? 'active' : ''}`}
          onClick={() => setActiveTab('medications')}
        >
          💊 药品
        </button>
        <button 
          className={`nav-btn ${activeTab === 'stats' ? 'active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          📊 统计
        </button>
      </nav>

      {activeTab === 'home' && (
        <main className="dashboard-main fade-in">
          <PreviousDayMissed 
            dosages={yesterdayMissed} 
            onToggle={handleToggle} 
          />
          
          <div className="meal-cards">
            <MealPeriodCard
              period={DosagePeriod.BREAKFAST}
              title="🌅 早餐"
              dosages={todayDosages[DosagePeriod.BREAKFAST]}
              onToggle={handleToggle}
            />
            <MealPeriodCard
              period={DosagePeriod.LUNCH}
              title="☀️ 中餐"
              dosages={todayDosages[DosagePeriod.LUNCH]}
              onToggle={handleToggle}
            />
            <MealPeriodCard
              period={DosagePeriod.DINNER}
              title="🌙 晚餐"
              dosages={todayDosages[DosagePeriod.DINNER]}
              onToggle={handleToggle}
            />
          </div>
        </main>
      )}

      {activeTab === 'medications' && (
        <main className="dashboard-main fade-in">
          {showForm ? (
            <MedicationForm
              onSubmit={handleAddMedication}
              onCancel={() => setShowForm(false)}
            />
          ) : (
            <>
              <button className="add-btn" onClick={() => setShowForm(true)}>
                ➕ 添加药品
              </button>
              
              {medications.length === 0 ? (
                <div className="empty-state">
                  <span className="empty-icon">💊</span>
                  <p className="empty-title">暂无药品</p>
                  <p className="empty-hint">点击上方按钮添加您的第一个药品</p>
                </div>
              ) : (
                <ul className="medications-list">
                  {medications.map((med, index) => (
                    <li 
                      key={med.id} 
                      className="medication-card slide-in"
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      <div className="med-info">
                        <h4>{med.name}</h4>
                        <p>{med.dosage} {unitLabels[med.unit]} · {med.dailyFrequency}次/天</p>
                      </div>
                      <button 
                        className="delete-btn"
                        onClick={() => handleDeleteMedication(med.id)}
                        aria-label={`删除 ${med.name}`}
                      >
                        删除
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </main>
      )}

      {activeTab === 'stats' && (
        <main className="dashboard-main fade-in">
          <StatisticsView />
        </main>
      )}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map(toast => (
            <div key={toast.id} className={`toast ${toast.type}`}>
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}