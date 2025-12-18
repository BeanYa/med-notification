# 设计文档

## 概述

用药提醒应用是一个基于Web技术的本地应用程序，使用现代前端框架构建。应用采用组件化架构，将药品管理、服药跟踪和数据统计功能分离为独立模块。系统使用浏览器本地存储来持久化数据，确保用户数据的隐私性和可用性。

## 架构

### 整体架构
应用采用分层架构模式：
- **表示层 (Presentation Layer)**: React组件负责用户界面渲染和交互
- **业务逻辑层 (Business Logic Layer)**: 服务类处理药品管理、服药记录和统计计算
- **数据访问层 (Data Access Layer)**: 仓储模式封装本地存储操作
- **数据持久层 (Data Persistence Layer)**: 浏览器LocalStorage存储用户数据

### 技术栈
- **前端框架**: React 18 with TypeScript
- **状态管理**: React Context + useReducer
- **样式**: CSS Modules 或 Styled Components
- **数据存储**: Browser LocalStorage
- **构建工具**: Vite
- **测试框架**: Vitest + React Testing Library

## 组件和接口

### 核心组件

#### MedicationManager
负责药品的增删改查操作
```typescript
interface MedicationManager {
  // 添加新药品时不影响已存在的药品和服用记录数据
  // 新药品仅为当天及之后创建服用记录，不为前一天创建未服用记录
  addMedication(medication: Medication): Promise<void>
  updateMedication(id: string, medication: Partial<Medication>): Promise<void>
  deleteMedication(id: string): Promise<void>
  getMedications(): Promise<Medication[]>
}
```

#### DosageTracker
管理服药记录和状态
```typescript
interface DosageTracker {
  recordDosage(medicationId: string, period: DosagePeriod, date: Date): Promise<void>
  getDosageStatus(medicationId: string, period: DosagePeriod, date: Date): Promise<boolean>
  getUncompletedDosages(date: Date): Promise<DosageRecord[]>
  resetDailyDosages(date: Date): Promise<void>
}
```

#### StatisticsCalculator
计算和生成统计数据
```typescript
interface StatisticsCalculator {
  calculateComplianceRate(days: number): Promise<number>
  getMissedDosages(days: number): Promise<DosageRecord[]>
  getDailyStatistics(days: number): Promise<DailyStats[]>
}
```

### UI组件

#### MainDashboard
主界面组件，包含四个区域的布局
- PreviousDayMissed: 前一天未服用区域
- MealPeriodCard: 早中晚餐时段卡片（3个实例）
- RefreshButton: 刷新按钮

#### MedicationForm
药品添加/编辑表单组件
- 支持所有药品属性的输入和验证
- 动态服用时段选择逻辑

#### StatisticsView
统计数据展示组件
- 7天服药依从性图表
- 关键指标摘要

## 数据模型

### Medication（药品）
```typescript
interface Medication {
  id: string
  name: string
  dosage: number
  unit: DosageUnit           // 使用中文单位显示
  dailyFrequency: 1 | 2 | 3
  periods: DosagePeriod[]
  takingMethod: TakingMethod // 必填字段，仅餐前/餐后两个选项
  createdAt: Date
  updatedAt: Date
}

enum DosageUnit {
  TABLET = 'tablet',    // 片 - 界面显示为中文 "片"
  GRANULE = 'granule',  // 颗 - 界面显示为中文 "颗"
  GRAM = 'gram',        // 克 - 界面显示为中文 "克"
  MILLIGRAM = 'mg'      // 毫克 - 界面显示为中文 "毫克"
}

enum DosagePeriod {
  BREAKFAST = 'breakfast',  // 早餐
  LUNCH = 'lunch',         // 中餐
  DINNER = 'dinner'        // 晚餐
}

enum TakingMethod {
  BEFORE_MEAL = 'before_meal',  // 餐前
  AFTER_MEAL = 'after_meal'     // 餐后
  // 注意：不提供"不限"选项，服用方式为必填字段
}
```

### DosageRecord（服药记录）
```typescript
interface DosageRecord {
  id: string
  medicationId: string
  date: Date
  period: DosagePeriod
  completed: boolean
  completedAt?: Date
}
```

### DailyStats（每日统计）
```typescript
interface DailyStats {
  date: Date
  totalDosages: number
  completedDosages: number
  complianceRate: number
  missedMedications: string[]
}
```

## 数据存储设计

### LocalStorage结构
```typescript
interface AppData {
  medications: Medication[]
  dosageRecords: DosageRecord[]
  lastCleanup: Date
}
```

### 数据清理策略
- 每次应用启动时检查数据年龄
- 自动删除超过7天的dosageRecords
- 保留所有medications直到用户手动删除

## 错误处理

### 数据验证
- 药品信息完整性验证
- 服用频次与时段匹配验证
- 日期有效性检查

### 存储错误处理
- LocalStorage容量限制处理
- 数据损坏恢复机制
- 网络离线状态处理

### 用户界面错误
- 表单验证错误提示
- 操作失败友好提示
- 数据加载失败处理

## 测试策略

### 单元测试
- 数据模型验证函数测试
- 业务逻辑服务类测试
- 工具函数测试

### 组件测试
- React组件渲染测试
- 用户交互行为测试
- 状态变化测试

### 集成测试
- 端到端用户流程测试
- 数据持久化集成测试
- 跨组件交互测试

### 属性测试框架
使用 **fast-check** 进行属性测试，验证系统的通用属性和不变量。每个属性测试将运行最少100次迭代以确保充分的随机性覆盖。

## 正确性属性

*属性是指在系统的所有有效执行中都应该保持为真的特征或行为——本质上是关于系统应该做什么的正式声明。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

### 属性1: 药品信息完整性验证
*对于任何* 药品添加操作，当缺少必填字段（名称、剂量、单位、频次）时，系统应该拒绝保存并要求完整输入
**验证: 需求 1.1**

### 属性2: 频次与时段匹配规则
*对于任何* 药品配置，服用时段的数量必须等于每日频次（1次对应1个时段，2次对应2个时段，3次对应3个时段且自动选择全部）
**验证: 需求 1.2, 1.3, 1.4**

### 属性3: 药品数据持久化往返
*对于任何* 有效的药品对象，保存到本地存储后再读取应该得到相同的药品信息
**验证: 需求 1.5**

### 属性4: 未服用药物条件显示
*对于任何* 日期，当且仅当前一天存在未服用药物时，主界面应该显示"前一天未服用"区域
**验证: 需求 2.2**

### 属性5: 药物时段分类显示
*对于任何* 药物和时段组合，药物应该只在其配置的服用时段对应的界面区域中显示
**验证: 需求 2.4**

### 属性6: 服药状态切换
*对于任何* 药物，点击操作应该将其服用状态从"未服用"切换为"已服用"，或从"已服用"切换为"未服用"
**验证: 需求 2.5**

### 属性7: 刷新操作完整性
*对于任何* 刷新操作，执行后前一天所有药物应标记为已服用，当天所有药物应重置为未服用状态
**验证: 需求 3.1, 3.2**

### 属性8: 界面状态同步
*对于任何* 数据状态变更，主界面显示应该立即反映最新的服药状态
**验证: 需求 3.3**

### 属性9: 统计数据完整性
*对于任何* 统计计算，结果必须包含服药完成率和未服用次数等关键指标
**验证: 需求 4.3**

### 属性10: 数据修改即时持久化
*对于任何* 用户数据修改操作（添加药品、更改服药状态等），更改应该立即保存到本地存储
**验证: 需求 5.1**

### 属性11: 7天数据窗口维护
*对于任何* 数据保存操作，系统应该自动维护7天的数据窗口，删除超过7天的旧记录
**验证: 需求 5.2, 5.3**

### 属性12: 应用启动数据完整性
*对于任何* 应用启动，系统应该能够从本地存储完整加载所有药品信息和有效的服药记录
**验证: 需求 5.4**

### 属性13: 数据损坏处理
*对于任何* 损坏或无效的本地存储数据，系统应该能够检测并优雅处理，不影响应用正常运行
**验证: 需求 5.5**

### 属性14: 新药品数据隔离
*对于任何* 新药品添加操作，已存在的药品数据和服用记录数据应该保持不变
**验证: 需求 1.7, 1.8**

### 属性15: 新药品不追溯前一天
*对于任何* 新添加的药品，系统仅为当天及之后的日期创建服用记录，不为前一天创建未服用记录
**验证: 需求 1.9**

### 属性16: 服用方式必选且仅两选项
*对于任何* 药品添加或编辑操作，服用方式字段必须选择，且仅提供"餐前"和"餐后"两个选项
**验证: 需求 1.6**

### 属性17: 单位中文显示
*对于任何* 药品信息展示，剂量单位应使用中文形式显示（片、颗、克、毫克）
**验证: 需求 2.6**