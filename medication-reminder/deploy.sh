#!/bin/bash

# 用药提醒应用 - Linux/macOS 部署脚本

set -e

IMAGE_NAME="medication-reminder"
CONTAINER_NAME="medication-app"
PORT="${1:-3000}"

echo "=========================================="
echo "  用药提醒应用 Docker 部署脚本"
echo "=========================================="

# 检查 Docker 是否安装
if ! command -v docker &> /dev/null; then
    echo "错误: Docker 未安装，请先安装 Docker"
    exit 1
fi

# 检查 Docker 服务是否运行
if ! docker info &> /dev/null; then
    echo "错误: Docker 服务未运行，请启动 Docker"
    exit 1
fi

echo "[1/4] 停止并删除旧容器（如存在）..."
docker stop $CONTAINER_NAME 2>/dev/null || true
docker rm $CONTAINER_NAME 2>/dev/null || true

echo "[2/4] 构建 Docker 镜像..."
docker build -t $IMAGE_NAME .

echo "[3/4] 启动容器..."
docker run -d \
    -p $PORT:80 \
    --name $CONTAINER_NAME \
    --restart unless-stopped \
    $IMAGE_NAME

echo "[4/4] 验证部署..."
sleep 2
if docker ps | grep -q $CONTAINER_NAME; then
    echo ""
    echo "=========================================="
    echo "  部署成功!"
    echo "  访问地址: http://localhost:$PORT"
    echo "=========================================="
else
    echo "错误: 容器启动失败"
    docker logs $CONTAINER_NAME
    exit 1
fi
