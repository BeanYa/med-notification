@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

:: 用药提醒应用 - Windows CMD 部署脚本

set IMAGE_NAME=medication-reminder
set CONTAINER_NAME=medication-app
set PORT=%1
if "%PORT%"=="" set PORT=3000

echo ==========================================
echo   用药提醒应用 Docker 部署脚本
echo ==========================================

:: 检查 Docker 是否安装
docker --version >nul 2>&1
if errorlevel 1 (
    echo 错误: Docker 未安装，请先安装 Docker Desktop
    exit /b 1
)

:: 检查 Docker 服务是否运行
docker info >nul 2>&1
if errorlevel 1 (
    echo 错误: Docker 服务未运行，请启动 Docker Desktop
    exit /b 1
)

echo [1/4] 停止并删除旧容器（如存在）...
docker stop %CONTAINER_NAME% 2>nul
docker rm %CONTAINER_NAME% 2>nul

echo [2/4] 构建 Docker 镜像...
docker build -t %IMAGE_NAME% .
if errorlevel 1 (
    echo 错误: 镜像构建失败
    exit /b 1
)

echo [3/4] 启动容器...
docker run -d -p %PORT%:80 --name %CONTAINER_NAME% --restart unless-stopped %IMAGE_NAME%
if errorlevel 1 (
    echo 错误: 容器启动失败
    exit /b 1
)

echo [4/4] 验证部署...
timeout /t 2 /nobreak >nul

docker ps --filter "name=%CONTAINER_NAME%" --format "{{.Names}}" | findstr /c:"%CONTAINER_NAME%" >nul
if errorlevel 1 (
    echo 错误: 容器启动失败
    docker logs %CONTAINER_NAME%
    exit /b 1
)

echo.
echo ==========================================
echo   部署成功!
echo   访问地址: http://localhost:%PORT%
echo ==========================================

endlocal
