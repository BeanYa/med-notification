# 设计文档

## 概述

本设计为用药提醒应用提供Docker容器化部署方案。采用多阶段构建策略，第一阶段使用Node.js构建React应用，第二阶段使用Nginx作为轻量级静态文件服务器。同时创建README文档提供完整的项目说明和部署指南。

## 架构

### Docker部署架构

```
┌─────────────────────────────────────────┐
│           Docker Container              │
│  ┌───────────────────────────────────┐  │
│  │            Nginx                  │  │
│  │    (Static File Server)           │  │
│  │         Port 80                   │  │
│  └───────────────────────────────────┘  │
│  ┌───────────────────────────────────┐  │
│  │      /usr/share/nginx/html        │  │
│  │    (React Build Output)           │  │
│  └───────────────────────────────────┘  │
└─────────────────────────────────────────┘
              │
              ▼ Port Mapping
         Host Port (e.g., 3000)
```

### 多阶段构建流程

```
Stage 1: Build Stage (node:20-alpine)
├── 安装依赖 (npm ci)
└── 构建应用 (npm run build)
        │
        ▼
Stage 2: Production Stage (nginx:alpine)
├── 复制构建产物到Nginx目录
├── 配置Nginx (SPA路由支持)
└── 暴露端口80
```

## 组件和接口

### Dockerfile

多阶段构建配置文件，位于 `medication-reminder/Dockerfile`

```dockerfile
# 构建阶段
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# 生产阶段
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

### Nginx配置

SPA路由支持配置，位于 `medication-reminder/nginx.conf`

```nginx
server {
    listen 80;
    server_name localhost;
    root /usr/share/nginx/html;
    index index.html;
    
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```

### .dockerignore

排除不必要文件，优化构建速度

```
node_modules
dist
.git
*.md
```

## 数据模型

本功能不涉及新的数据模型，仅为部署配置。

## 正确性属性

*属性是指在系统的所有有效执行中都应该保持为真的特征或行为——本质上是关于系统应该做什么的正式声明。属性作为人类可读规范和机器可验证正确性保证之间的桥梁。*

基于预分析，本功能的验收标准主要涉及配置文件创建和文档编写，属于一次性操作和静态内容验证，不适合属性测试。所有验收标准通过示例测试（手动验证Docker构建和运行）即可验证。

无需属性测试。

## 错误处理

### Docker构建错误
- 依赖安装失败：检查网络连接和npm registry配置
- 构建失败：检查TypeScript编译错误

### 容器运行错误
- 端口冲突：更换映射端口
- 权限问题：检查文件权限

## 测试策略

### 手动验证
由于本功能主要涉及配置文件和文档，采用手动验证方式：

1. **Docker构建验证**
   - 执行 `docker build -t medication-reminder .`
   - 验证构建成功完成

2. **容器运行验证**
   - 执行 `docker run -p 3000:80 medication-reminder`
   - 访问 `http://localhost:3000` 验证应用可访问

3. **README文档验证**
   - 检查文档包含所有必要章节
   - 验证部署步骤可执行
