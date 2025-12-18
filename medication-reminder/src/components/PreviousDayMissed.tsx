import { DosageUnit, TakingMethod, DosagePeriod } from '../types'
import { DosageWithMedication } from '../services/dosageService'
import './PreviousDayMissed.css'

interface PreviousDayMissedProps {
  dosages: DosageWithMedication[]
  onToggle: (recordId: string) => void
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

export function PreviousDayMissed({ dosages, onToggle }: PreviousDayMissedProps) {
  // 如果没有未服用的药物，不显示此区域
  if (dosages.length === 0) {
    return null
  }

  return (
    <div className="previous-day-missed">
      <h3 className="missed-title">⚠️ 前一天未服用</h3>
      <ul className="missed-list">
        {dosages.map(({ record, medication }) => (
          <li
            key={record.id}
            className="missed-item"
            onClick={() => onToggle(record.id)}
          >
            <div className="missed-info">
              <span className="missed-name">{medication.name}</span>
              <span className="missed-details">
                {medication.dosage} {unitLabels[medication.unit]} · {periodLabels[record.period]}
              </span>
            </div>
            <button className="mark-taken-btn">
              标记已服用
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}