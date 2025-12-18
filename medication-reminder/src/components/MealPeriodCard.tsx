import { DosagePeriod, DosageUnit, TakingMethod } from '../types'
import { DosageWithMedication } from '../services/dosageService'
import './MealPeriodCard.css'

interface MealPeriodCardProps {
  period: DosagePeriod
  title: string
  dosages: DosageWithMedication[]
  onToggle: (recordId: string) => void
}

const unitLabels: Record<DosageUnit, string> = {
  [DosageUnit.TABLET]: '片',
  [DosageUnit.GRANULE]: '颗',
  [DosageUnit.GRAM]: '克',
  [DosageUnit.MILLIGRAM]: '毫克'
}

const takingMethodLabels: Record<TakingMethod, string> = {
  [TakingMethod.BEFORE_MEAL]: '餐前',
  [TakingMethod.AFTER_MEAL]: '餐后'
}

export function MealPeriodCard({ period, title, dosages, onToggle }: MealPeriodCardProps) {
  if (dosages.length === 0) {
    return (
      <div className={`meal-card meal-card-${period}`}>
        <h3 className="meal-card-title">{title}</h3>
        <p className="no-medications">暂无药品</p>
      </div>
    )
  }

  return (
    <div className={`meal-card meal-card-${period}`}>
      <h3 className="meal-card-title">{title}</h3>
      <ul className="medication-list">
        {dosages.map(({ record, medication }) => (
          <li
            key={record.id}
            className={`medication-item ${record.completed ? 'completed' : ''}`}
            onClick={() => onToggle(record.id)}
          >
            <div className="medication-info">
              <span className="medication-name">{medication.name}</span>
              <span className="medication-dosage">
                {medication.dosage} {unitLabels[medication.unit]}
                {medication.takingMethod && ` · ${takingMethodLabels[medication.takingMethod]}`}
              </span>
            </div>
            <div className="medication-status">
              {record.completed ? '✓ 已服用' : '○ 未服用'}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}