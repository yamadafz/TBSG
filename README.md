# 餐饮新店查询工具

一款基于 Electron 的桌面应用，用于查询指定区域内最新注册的餐饮店铺，支持地图展示、工商信息自动查询、营业执照注册时间筛选等功能。

## 功能特性

- **地图定位** - Windows 系统精确定位 + IP 定位兜底
- **天眼查集成** - 通过 MCP 接口自动查询企业工商信息（成立日期、法人、注册资本等）
- **新店筛选** - 按注册时间筛选新开店铺（可自定义月数）
- **区域搜索** - 支持按行业代码 + 地区代码精确搜索餐饮企业
- **数据导入** - 支持导入爱企查/天眼查导出的 Excel 文件，自动去重
- **地图标记聚合** - 大量标记使用 MarkerCluster 高性能渲染
- **多级缓存** - 企业信息缓存、区域搜索缓存、坐标缓存，启动秒级加载
- **批量地理编码** - 后台将地址转换为地图坐标并持久化

## 技术栈

| 组件 | 技术 |
|------|------|
| 桌面框架 | Electron 28 |
| 地图服务 | 高德地图 JS API 2.0 |
| 企业查询 | 天眼查 MCP 接口 |
| 定位 | Windows System.Device.Location + 高德 REST API |
| 数据处理 | xlsx（Excel解析） |
| 构建 | electron-builder |

## 安装与运行

### 开发模式

```bash
# 安装依赖
npm install

# 启动应用
npx electron .
```

### 构建可执行程序

```bash
# 构建免安装版（dist/win-unpacked/）
npm run build:dir

# 构建安装包（带桌面快捷方式）
npm run build
```

## 配置

应用配置保存在项目根目录的 `config.json`：

```json
{
  "tianyancha_api_key": "你的天眼查API Key",
  "amap_key": "你的高德地图API Key",
  "new_store_days": 30
}
```

### 天眼查 API Key

1. 访问 https://ai.tianyancha.com 获取 API Key
2. 在应用内点击「设置」→ 粘贴 API Key → 保存
3. 或通过 MCP 登录方式授权

### 高德地图 API Key

1. 访问 https://console.amap.com 创建应用
2. 获取 Web JS API Key
3. 在设置中填入（重启后生效）

## 使用说明

### 查询新店

1. 点击顶部「查询新店」按钮
2. 输入或在地图上选择位置
3. 设置时间范围（如 2 个月内）
4. 点击搜索，系统会自动查询天眼查并按注册日期排序

### 导入数据

1. 在爱企查/天眼查网页版高级搜索中导出 Excel
2. 打开设置 → 缓存管理 → 导入企业数据
3. 选择 xls/xlsx 文件导入
4. 相同企业名称自动去重

### 筛选与搜索

- **搜索框** - 按名称、地址、法人搜索
- **区域筛选** - 按行政区过滤
- **状态筛选** - 开业/存续/注销
- **筛选新店** - 按月数筛选最近注册的
- **地图标记** - 点击标记可定位到左侧卡片

## 项目结构

```
├── main.js              # Electron 主进程
├── preload.js           # 预加载脚本（IPC桥接）
├── index.html           # 主页面
├── renderer.js          # 前端逻辑
├── styles.css           # 样式
├── config.json          # 配置文件
├── package.json         # 项目配置
├── data/
│   ├── store-manager.js # 本地店铺数据管理
│   ├── tianyancha.js    # 天眼查 MCP 客户端
│   ├── cache.js         # 缓存模块
│   ├── company-cache.json  # 企业信息缓存
│   └── region-cache.json   # 区域搜索缓存
└── scripts/
    └── get-location.ps1 # Windows 系统定位脚本
```

## 版本

- **v1.1.0** - 当前版本

## 开发者

唐子洪
