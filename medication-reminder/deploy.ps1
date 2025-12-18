# 用药提醒应用 - Windows PowerShell 部署脚本

param(
    [int]$Port = 3000
)

$ErrorActionPreference = "Stop"

$ImageName = "medication-reminder"
$ContainerName = "medication-app"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  用药提醒应用 Docker 部署脚本" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 检查 Docker 是否安装
try {
    docker --version | Out-Null
} catch {
    Write-Host "错误: Docker 未安装，请先安装 Docker Desktop" -ForegroundColor Red
    exit 1
}

# 检查 Docker 服务是否运行
try {
    docker info | Out-Null
} catch {
    Write-Host "错误: Docker 服务未运行，请启动 Docker Desktop" -ForegroundColor Red
    exit 1
}

Write-Host "[1/4] 停止并删除旧容器（如存在）..." -ForegroundColor Yellow
docker stop $ContainerName 2>$null
docker rm $ContainerName 2>$null

Write-Host "[2/4] 构建 Docker 镜像..." -ForegroundColor Yellow
docker build -t $ImageName .
if ($LASTEXITCODE -ne 0) {
    Write-Host "错误: 镜像构建失败" -ForegroundColor Red
    exit 1
}

Write-Host "[3/4] 启动容器..." -ForegroundColor Yellow
docker run -d `
    -p ${Port}:80 `
    --name $ContainerName `
    --restart unless-stopped `
    $ImageName

if ($LASTEXITCODE -ne 0) {
    Write-Host "错误: 容器启动失败" -ForegroundColor Red
    exit 1
}

Write-Host "[4/4] 验证部署..." -ForegroundColor Yellow
Start-Sleep -Seconds 2

$running = docker ps --filter "name=$ContainerName" --format "{{.Names}}"
if ($running -eq $ContainerName) {
    Write-Host ""
    Write-Host "==========================================" -ForegroundColor Green
    Write-Host "  部署成功!" -ForegroundColor Green
    Write-Host "  访问地址: http://localhost:$Port" -ForegroundColor Green
    Write-Host "==========================================" -ForegroundColor Green
} else {
    Write-Host "错误: 容器启动失败" -ForegroundColor Red
    docker logs $ContainerName
    exit 1
}
