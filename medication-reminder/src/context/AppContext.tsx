import { createContext, useContext, useReducer, useCallback, ReactNode } from 'react'
import { Medication, DosagePeriod } from '../types'
import { MedicationService, MedicationInput } from '../services/medicationService'
import { DosageService, DosageWithMedication } from '../services/dosageService'
import { StatisticsService, OverallStats } from '../services/statisticsService'

// 状态类型
interface AppState {
  medications: Medication[]
  todayDosages: Record<DosagePeriod, DosageWithMedication[]>
  yesterdayMissed: DosageWithMedication[]
  statistics: OverallStats | null
  loading: boolean
  error: string | null
}

// Action类型
type AppAction =
  | { type: 'SET_LOADING'; payload: boolean }
  | { type: 'SET_ERROR'; payload: string | null }
  | { type: 'SET_MEDICATIONS'; payload: Medication[] }
  | { type: 'SET_TODAY_DOSAGES'; payload: Record<DosagePeriod, DosageWithMedication[]> }
  | { type: 'SET_YESTERDAY_MISSED'; payload: DosageWithMedication[] }
  | { type: 'SET_STATISTICS'; payload: OverallStats | null }
  | { type: 'REFRESH_ALL'; payload: AppState }

// 初始状态
const initialState: AppState = {
  medications: [],
  todayDosages: {
    [DosagePeriod.BREAKFAST]: [],
    [DosagePeriod.LUNCH]: [],
    [DosagePeriod.DINNER]: []
  },
  yesterdayMissed: [],
  statistics: null,
  loading: false,
  error: null
}

// Reducer
function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload }
    case 'SET_ERROR':
      return { ...state, error: action.payload }
    case 'SET_MEDICATIONS':
      return { ...state, medications: action.payload }
    case 'SET_TODAY_DOSAGES':
      return { ...state, todayDosages: action.payload }
    case 'SET_YESTERDAY_MISSED':
      return { ...state, yesterdayMissed: action.payload }
    case 'SET_STATISTICS':
      return { ...state, statistics: action.payload }
    case 'REFRESH_ALL':
      return action.payload
    default:
      return state
  }
}

// Context类型
interface AppContextType {
  state: AppState
  addMedication: (input: MedicationInput) => void
  updateMedication: (id: string, updates: Partial<MedicationInput>) => void
  deleteMedication: (id: string) => void
  toggleDosageStatus: (recordId: string) => void
  refresh: () => void
  loadData: () => void
}

const AppContext = createContext<AppContextType | null>(null)

// Provider组件
export function AppProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(appReducer, initialState)

  // 服务实例
  const medicationService = new MedicationService()
  const dosageService = new DosageService()
  const statisticsService = new StatisticsService()

  // 加载所有数据
  const loadData = useCallback(() => {
    dispatch({ type: 'SET_LOADING', payload: true })
    try {
      medicationService.reload()
      dosageService.reload()
      statisticsService.reload()

      const newState: AppState = {
        medications: medicationService.getAllMedications(),
        todayDosages: dosageService.getTodayDosages(),
        yesterdayMissed: dosageService.getYesterdayUncompletedDosages(),
        statistics: statisticsService.getWeeklyStatistics(),
        loading: false,
        error: null
      }
      dispatch({ type: 'REFRESH_ALL', payload: newState })
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '加载数据失败' })
      dispatch({ type: 'SET_LOADING', payload: false })
    }
  }, [])

  // 添加药品
  const addMedication = useCallback((input: MedicationInput) => {
    try {
      medicationService.addMedication(input)
      loadData()
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '添加药品失败' })
    }
  }, [loadData])

  // 更新药品
  const updateMedication = useCallback((id: string, updates: Partial<MedicationInput>) => {
    try {
      medicationService.updateMedication(id, updates)
      loadData()
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '更新药品失败' })
    }
  }, [loadData])

  // 删除药品
  const deleteMedication = useCallback((id: string) => {
    try {
      medicationService.deleteMedication(id)
      loadData()
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '删除药品失败' })
    }
  }, [loadData])

  // 切换服药状态
  const toggleDosageStatus = useCallback((recordId: string) => {
    try {
      dosageService.toggleDosageStatus(recordId)
      loadData()
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '更新状态失败' })
    }
  }, [loadData])

  // 刷新操作
  const refresh = useCallback(() => {
    try {
      dosageService.refresh()
      loadData()
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: '刷新失败' })
    }
  }, [loadData])

  const value: AppContextType = {
    state,
    addMedication,
    updateMedication,
    deleteMedication,
    toggleDosageStatus,
    refresh,
    loadData
  }

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

// Hook
export function useApp() {
  const context = useContext(AppContext)
  if (!context) {
    throw new Error('useApp must be used within an AppProvider')
  }
  return context
}