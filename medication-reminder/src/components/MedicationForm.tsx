import { useState, useEffect } from 'react'
import { DosageUnit, DosagePeriod, TakingMethod, DailyFrequency, Medication } from '../types'
import { validateMedication, isPeriodsEditable, getDefaultPeriodsForFrequency } from '../utils/validation'
import './MedicationForm.css'

interface MedicationFormProps {
  medication?: Medication
  onSubmit: (data: MedicationFormData) => void
  onCancel: () => void
}

export interface MedicationFormData {
  name: string
  dosage: number
  unit: DosageUnit
  dailyFrequency: DailyFrequency
  periods: DosagePeriod[]
  takingMethod: TakingMethod
}

const unitLabels: Record<DosageUnit, string> = {
  [DosageUnit.TABLET]: '片',
  [DosageUnit.GRANULE]: '颗',
  [DosageUnit.GRAM]: '克',
  [DosageUnit.MILLIGRAM]: '毫克'
}

const periodLabels: Record<DosagePeriod, string> = {
  [DosagePeriod.BREAKFAST]: '早餐',
  [DosagePeriod.LUNCH]: '中餐',
  [DosagePeriod.DINNER]: '晚餐'
}

const takingMethodLabels: Record<TakingMethod, string> = {
  [TakingMethod.BEFORE_MEAL]: '餐前',
  [TakingMethod.AFTER_MEAL]: '餐后'
}

export function MedicationForm({ medication, onSubmit, onCancel }: MedicationFormProps) {
  const [name, setName] = useState(medication?.name || '')
  const [dosage, setDosage] = useState(medication?.dosage?.toString() || '')
  const [unit, setUnit] = useState<DosageUnit>(medication?.unit || DosageUnit.TABLET)
  const [dailyFrequency, setDailyFrequency] = useState<DailyFrequency>(medication?.dailyFrequency || 1)
  const [periods, setPeriods] = useState<DosagePeriod[]>(medication?.periods || [])
  const [takingMethod, setTakingMethod] = useState<TakingMethod>(medication?.takingMethod || TakingMethod.BEFORE_MEAL)
  const [errors, setErrors] = useState<string[]>([])

  // 当频次改变时，自动调整时段
  useEffect(() => {
    if (dailyFrequency === 3) {
      setPeriods(getDefaultPeriodsForFrequency(3))
    } else if (periods.length > dailyFrequency) {
      setPeriods(periods.slice(0, dailyFrequency))
    }
  }, [dailyFrequency])

  const handlePeriodToggle = (period: DosagePeriod) => {
    if (!isPeriodsEditable(dailyFrequency)) return

    if (periods.includes(period)) {
      setPeriods(periods.filter(p => p !== period))
    } else if (periods.length < dailyFrequency) {
      setPeriods([...periods, period])
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    
    const formData: MedicationFormData = {
      name: name.trim(),
      dosage: parseFloat(dosage) || 0,
      unit,
      dailyFrequency,
      periods: dailyFrequency === 3 ? getDefaultPeriodsForFrequency(3) : periods,
      takingMethod
    }

    const validation = validateMedication(formData)
    if (!validation.valid) {
      setErrors(validation.errors)
      return
    }

    setErrors([])
    onSubmit(formData)
  }

  return (
    <form className="medication-form" onSubmit={handleSubmit}>
      <h2>{medication ? '编辑药品' : '添加药品'}</h2>
      
      {errors.length > 0 && (
        <div className="form-errors">
          {errors.map((error, index) => (
            <p key={index} className="error">{error}</p>
          ))}
        </div>
      )}

      <div className="form-group">
        <label htmlFor="name">药品名称 *</label>
        <input
          id="name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="请输入药品名称"
          required
        />
      </div>

      <div className="form-row">
        <div className="form-group">
          <label htmlFor="dosage">剂量 *</label>
          <input
            id="dosage"
            type="number"
            min="0.1"
            step="0.1"
            value={dosage}
            onChange={(e) => setDosage(e.target.value)}
            placeholder="剂量"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="unit">单位 *</label>
          <select
            id="unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value as DosageUnit)}
          >
            {Object.entries(unitLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="frequency">服用频次 *</label>
        <select
          id="frequency"
          value={dailyFrequency}
          onChange={(e) => setDailyFrequency(parseInt(e.target.value) as DailyFrequency)}
        >
          <option value={1}>1次/天</option>
          <option value={2}>2次/天</option>
          <option value={3}>3次/天</option>
        </select>
      </div>

      <div className="form-group">
        <label>服用时段 * {!isPeriodsEditable(dailyFrequency) && '(自动选择)'}</label>
        <div className="period-checkboxes">
          {Object.entries(periodLabels).map(([value, label]) => (
            <label key={value} className="checkbox-label">
              <input
                type="checkbox"
                checked={periods.includes(value as DosagePeriod)}
                onChange={() => handlePeriodToggle(value as DosagePeriod)}
                disabled={!isPeriodsEditable(dailyFrequency)}
              />
              {label}
            </label>
          ))}
        </div>
        <p className="hint">
          {dailyFrequency === 1 && '请选择1个时段'}
          {dailyFrequency === 2 && '请选择2个时段'}
          {dailyFrequency === 3 && '3次/天自动选择全部时段'}
        </p>
      </div>

      <div className="form-group">
        <label htmlFor="takingMethod">服用方式 *</label>
        <select
          id="takingMethod"
          value={takingMethod}
          onChange={(e) => setTakingMethod(e.target.value as TakingMethod)}
          required
        >
          {Object.entries(takingMethodLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <div className="form-actions">
        <button type="button" className="btn-cancel" onClick={onCancel}>
          取消
        </button>
        <button type="submit" className="btn-submit">
          {medication ? '保存' : '添加'}
        </button>
      </div>
    </form>
  )
}