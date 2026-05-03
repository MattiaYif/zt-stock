# A股涨停复盘

基于 EdgeOne Pages + KV 的 A 股涨停板复盘工具。

## 功能

- 每日涨停股票一览（懒加载 + KV 缓存）
- 按板块/连板数筛选
- 支持排序、搜索
- 非交易日不显示

## 部署

1. Fork 本仓库到你的 GitHub
2. 登录 [EdgeOne Pages](https://edgeone.ai/pages)
3. 创建新项目，连接 GitHub 仓库
4. 在项目设置中绑定 KV 命名空间，变量名设为 `STOCK_KV`
5. 部署完成

## KV 配置

在 EdgeOne Pages 项目设置中：

- 创建 KV 命名空间
- 绑定到环境变量 `STOCK_KV`

## 数据来源

选股宝（华尔街见闻旗下）公开 API
