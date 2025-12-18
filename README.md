# 用药提醒应用

一个帮助用户管理日常药物服用的本地Web应用程序。支持添加药品、跟踪服药情况、查看服药统计。

## 功能特性

- **药品管理**: 添加和管理药品信息（名称、剂量、单位、频次、服用时段、服用方式）
- **服药跟踪**: 按早餐、中餐、晚餐时段显示当日需服用药物，点击切换服用状态
- **前一天提醒**: 显示前一天未服用的药物
- **刷新功能**: 一键将前一天未服用药物标记为已服用，重置当天状态
- **数据统计**: 查看最近7天的服药完成率和统计数据
- **本地存储**: 数据保存在浏览器本地，保留7天记录

## 技术栈

- **前端框架**: React 18 + TypeScript
- **构建工具**: Vite
- **测试框架**: Vitest + React Testing Library + fast-check
- **生产部署**: Docker + Nginx

## 项目结构

```
medication-reminder/
├── src/
│   ├── components/      # React组件
│   ├── context/         # React Context状态管理
│   ├── repositories/    # 数据存储层
│   ├── services/        # 业务逻辑服务
│   ├── types/           # TypeScript类型定义
│   ├── utils/           # 工具函数
│   └── test/            # 测试配置
├── Dockerfile           # Docker构建配置
├── nginx.conf           # Nginx配置
└── package.json
```

## 本地开发

### 环境要求

- Node.js 20+
- npm 9+

### 安装依赖

```bash
cd medication-reminder
npm install
```

### 启动开发服务器

```bash
npm run dev
```

访问 http://localhost:5173

### 运行测试

```bash
npm test
```

### 构建生产版本

```bash
npm run build
```

## Docker部署

### 环境要求

- Docker 20+

### 一键部署脚本

项目提供跨平台部署脚本，自动完成构建和启动。

**Windows (PowerShell):**
```powershell
cd medication-reminder
.\deploy.ps1              # 默认端口 3000
.\deploy.ps1 -Port 8080   # 自定义端口
```

**Windows (CMD):**
```cmd
cd medication-reminder
deploy.bat                # 默认端口 3000
deploy.bat 8080           # 自定义端口
```

**Linux / macOS:**
```bash
cd medication-reminder
chmod +x deploy.sh
./deploy.sh               # 默认端口 3000
./deploy.sh 8080          # 自定义端口
```

### 手动部署

**构建镜像:**
```bash
cd medication-reminder
docker build -t medication-reminder .
```

**运行容器:**
```bash
docker run -d -p 3000:80 --name medication-app --restart unless-stopped medication-reminder
```

访问 http://localhost:3000

### 停止容器

```bash
docker stop medication-app
docker rm medication-app
```
