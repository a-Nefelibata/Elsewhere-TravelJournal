# Elsewhere · 时空旅迹

一个在自己电脑上运行的单人旅行手账。你可以按旅程记录城市停留、照片和日记，再从一张复古航海图上回看走过的地方。点击地图上的国家，信笺卷轴会展开，列出停留天数、相关旅程和到访城市。

## 可以做什么

- **记录旅程**：创建旅程、上传封面，在路线地图和时间轴上整理城市与停留日期。
- **写图文日记**：插入照片、关联旅程中的停留地点，给想再读的文章加星标。
- **回看足迹**：浏览到访国家和城市。只有同时标记为「已到访」和「计入足迹」的停留才会点亮地图，所以可以提前填写路线。
- **整理旅行收藏**：查看到访分布、月度趋势与日记统计，为喜欢的城市建立榜单、添加理由并调整顺序。

![时空旅迹首页：航海图上的旅行足迹与最近旅程卡片](docs/assets/screenshot-homepage-overview.png)
![时空旅迹首页：点击地图板块展开便签](docs/assets/screenshot-homepage-footprint-detail.png)
![我的旅程页-CoverFlow：每段旅程是一册藏书](docs/assets/screenshot-trips.png)
![我的旅程-旅程详情-沿途日历](docs/assets/screenshot-trip-calendar.png)
![我的旅程-旅程详情-日记列表页：花园便签](docs/assets/screenshot-diaries-list.png)
![我的旅程-旅程详情-日记编辑](docs/assets/screenshot-edit-diary.png)

前端使用 React、TypeScript、Vite 和 MUI，日记编辑器基于 Tiptap。后端使用 FastAPI、SQLAlchemy 和 PostgreSQL。地图边界和城市目录随仓库提供，地点搜索与地图展示无需第三方地图密钥。

## 本地运行

准备好 Git、Node.js 24（含 npm）、Python 3.10 和正在运行的 PostgreSQL（项目使用 PostgreSQL 18）。以下步骤适用于新克隆的仓库；Windows 命令使用 PowerShell。

### 1. 获取代码并准备数据库

```sh
git clone https://github.com/a-Nefelibata/Elsewhere-TravelJournal.git
cd Elsewhere-TravelJournal
```

用有权限创建角色和数据库的管理员连接 PostgreSQL，在 **psql** 中执行以下命令。`\password` 会提示输入新角色的密码。

```sql
CREATE ROLE travel_journal LOGIN;
\password travel_journal
CREATE DATABASE travel_journal OWNER travel_journal;
```

### 2. 配置后端

进入 `backend`，将 [环境变量示例](backend/.env.example) 复制为 `.env`，并激活 Python 虚拟环境。

**Windows PowerShell**

```powershell
cd backend
Copy-Item .env.example .env
python -m venv .venv
./.venv/Scripts/Activate.ps1
```

**macOS / Linux**

```sh
cd backend
cp .env.example .env
python3 -m venv .venv
source .venv/bin/activate
```

编辑 `backend/.env` 中的 `DATABASE_URL`，将 `REPLACE_WITH_PASSWORD` 换成刚设置的角色密码。如果密码含 `@`、`/` 等 URL 特殊字符，请先对密码做百分号编码。数据库在其他主机或端口时，一并调整地址。

```dotenv
DATABASE_URL=postgresql+psycopg://travel_journal:REPLACE_WITH_PASSWORD@127.0.0.1:5432/travel_journal
```

其余配置可以先用示例值。`UPLOAD_DIR` 默认指向 `backend/uploads/`，用于保存上传的原图；`APP_TIMEZONE` 默认是 `Asia/Shanghai`，用于按当地日期计算统计。`backend/.env` 和上传目录已加入 Git 忽略规则。

### 3. 初始化并启动后端

在刚才已激活虚拟环境的 `backend` 目录中运行：

```sh
python -m pip install -r requirements.txt
python -m alembic upgrade head
python scripts/import_geography.py
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

首次导入会建立国家和城市目录，你的个人旅程从空白开始。保持终端运行，可以打开[健康检查](http://127.0.0.1:8000/api/health)确认数据库已连接，也可以浏览[交互式 API 文档](http://127.0.0.1:8000/api/docs)。

### 4. 启动前端

新开一个终端，从仓库根目录运行：

```sh
cd frontend
npm ci
npm run dev
```

打开 **[http://127.0.0.1:5173](http://127.0.0.1:5173/)**，进入「我的旅程」创建第一段旅程。前端通过 Vite 将 `/api` 和 `/media` 请求代理到本机 8000 端口。此应用按单人本机使用设计，默认监听回环地址，没有登录或访问控制。

以后在 Windows 上启动时，可从仓库根目录，在两个 PowerShell 终端分别运行 [start-backend.ps1](scripts/start-backend.ps1) 和 [start-frontend.ps1](scripts/start-frontend.ps1)。

## 开发与数据维护

| 任务 | 操作 |
| --- | --- |
| 前端测试与构建 | 在 `frontend/` 中执行 `npm test` 和 `npm run build`。 |
| 后端测试 | 在 psql 中执行 `CREATE DATABASE travel_journal_test OWNER travel_journal;` 创建独立测试库。在 `backend/` 激活虚拟环境，执行 `python -m pip install -r requirements-dev.txt` 和 `python -m pytest -q`。测试使用配置中的连接账号访问同一实例里的 `travel_journal_test`。 |
| 备份或搬迁 | 旅程、停留和日记存于 PostgreSQL，照片原图存于上传目录，两部分需要一起备份。见[备份与恢复指南](docs/BACKUP_RESTORE.md)。 |
| 查看地理数据来源 | 城市目录来自 GeoNames，地图边界来自 Natural Earth。快照、署名和导入说明见[地理数据文档](data/README.md)。 |
