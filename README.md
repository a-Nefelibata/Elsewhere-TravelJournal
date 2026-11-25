# 旅行日志

单人本机使用的旅行日志，React 前端、FastAPI 后端、PostgreSQL 持久化。新接手项目请先读 [应用与 UI 美化交接指南](docs/UI_HANDOFF.md)。最初的功能需求见 [第一版交接说明](docs/TRAVEL_JOURNAL_V1_HANDOFF.md)。

## 当前进度

截至 2026-11-23，旅程与停留、图文日记、足迹地图、旅行统计、自定义榜单的功能和交互均已实现，当前处于逐页视觉美化阶段。足迹地图首页已按 v3 航海图册设计完成并验收，包括分层地图、足迹详情信笺卷轴和最近旅程卡片。桌面侧栏与手机底部导航已在所有页面统一。可对照 [首页设计定稿](docs/assets/updated-design-homepage.png) 和 [交接指南中的实拍](docs/UI_HANDOFF.md)。

## 本机环境

- Windows / PowerShell 7；Node 24.20.0、npm 11.19.0；Python 3.10.2。
- Docker Desktop 4.89.0 / Engine 29.7.2。
- 复用 `tasksagent-postgres-1` 中 PostgreSQL 18.6，宿主机端口 5432，保留原持久卷。
- 开发数据库 `travel_journal`，测试数据库 `travel_journal_test`，专用角色 `travel_journal`；不访问 TasksAgent 业务表。
- 前端精确版本在 `frontend/package.json` 与 `package-lock.json`；后端运行与测试依赖分别锁定在 `backend/requirements.txt`、`backend/requirements-dev.txt`。

## 安装与数据库准备

以下命令从 `D:\TravelJournal_React` 执行。当前机器已安装好依赖并完成迁移，无需重复初始化。

```powershell
docker start tasksagent-postgres-1
./scripts/provision-database.ps1
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt --index-url https://pypi.org/simple
Set-Location frontend
npm ci --registry=https://registry.npmjs.org
Set-Location ../backend
./.venv/Scripts/python.exe -m alembic upgrade head
Set-Location ..
backend/.venv/Scripts/python.exe backend/scripts/import_geography.py
```

`provision-database.ps1` 仅在账号不存在时生成随机密码，保存到忽略的 `backend/.env`。账号或环境文件已存在时不重置、不覆盖；开发库或测试库已存在时核实所有者再复用。不需要启动 Redis。

换机器时，按 `backend/.env.example` 配置独立 PostgreSQL 的连接地址；不要复制或提交真实密码。数据库账号需要能够管理自己的 schema，以便 Alembic 迁移。仅运行时依赖可安装 `backend/requirements.txt`。

### 此机器曾出现的安装问题

本次首次创建虚拟环境时，沙箱中的 `ensurepip` 临时目录访问被拒绝，正常权限下重跑成功；这不是应用故障。

Windows 系统代理对 HTTPS 自动使用了 HTTPS 协议的代理地址，旧 pip 因此报 `check_hostname requires server_hostname`。本次安装使用以下**进程级**设置成功，不修改系统或全局 pip 配置：

```powershell
# 仅在当前系统代理仍是本机 7897 端口时使用。
$env:HTTP_PROXY = 'http://127.0.0.1:7897'
$env:HTTPS_PROXY = 'http://127.0.0.1:7897'
$env:NO_PROXY = 'localhost,127.0.0.1'
backend/.venv/Scripts/python.exe -m pip install --upgrade pip --index-url https://pypi.org/simple
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements-dev.txt --index-url https://pypi.org/simple
```

本机 npm 默认镜像源查询失败，本项目安装命令显式指定官方源，全局 npm 配置未更改。不要通过禁用 TLS 验证解决下载问题。

## 启动

打开两个 PowerShell 终端，均从项目根目录执行：

```powershell
# 终端一
./scripts/start-backend.ps1
```

```powershell
# 终端二
./scripts/start-frontend.ps1
```

- 应用：<http://127.0.0.1:5173/>
- API 文档：<http://127.0.0.1:8000/api/docs>
- Health：<http://127.0.0.1:8000/api/health>

前端通过相对 `/api` 与 `/media` 地址访问，由 Vite 代理到后端。`POST /api/media` 接收 multipart 图片，`GET /media/:id` 读取资源。默认只监听本机。前端使用固定端口 5173，冲突会报错；修改端口时同步调整配置与说明。

停止服务时在对应终端按 Ctrl+C。Docker 引擎 running 不代表数据库容器 running；数据库连接失败时先检查 `docker ps` 和 `docker start tasksagent-postgres-1`。

### 家中与咖啡店的访问方式

咖啡店 Public Wi-Fi 默认使用上面的本机启动命令，应用只在 `127.0.0.1:5173` 可用。

家中可信 Wi-Fi：在 Windows 网络属性确认此网络为 **Private（专用）**，然后使用：

```powershell
# 此机器已安装 Private 规则；换机器或网卡时，在管理员 PowerShell 中执行一次。
./scripts/enable-lan.ps1 -InterfaceAlias WLAN
# 普通 PowerShell 启动前端；后端仍用 start-backend.ps1，只监听 loopback。
./scripts/start-frontend.ps1 -Lan
```

手机同 Wi-Fi 打开 `http://<电脑 WLAN IPv4>:5173/`，地址可由 `Get-NetIPAddress -InterfaceAlias WLAN -AddressFamily IPv4` 查看。2026-10-14 咖啡店地址为 `192.168.110.228`；回家 DHCP 地址可能改变，不写死到代码。物理上是家中路由器不代表 Windows 已将网络标为 Private；脚本按 Windows 的实际网络类型检查，不会自动改变咖啡店网络类型。

规则 `TravelJournal-Vite-LocalSubnet` 仅允许 Node 程序、TCP 5173、指定 WLAN 网卡、LocalSubnet；脚本默认只有 Private profile。8000 保持本机监听，不添加其入站规则。2026-10-15 用户批准后为实机联调启用了 Private/Public 规则，手机验证通过；后续以当前 Windows 网络和规则实际状态为准。Public 网络直接 `-Lan` 会被脚本拒绝。

若明确需要在 Public 网络进行手机联调，额外显式启用（这会允许同子网的其他设备访问没有登录的应用）：

```powershell
# 管理员 PowerShell，仅在决定开放当前公共网络时执行。
./scripts/enable-lan.ps1 -AllowPublicNetwork
./scripts/start-frontend.ps1 -Lan -AllowPublicNetwork
```

联调后可停止前端，并在管理员终端重新执行 `enable-lan.ps1` 恢复 Private-only，或执行 `enable-lan.ps1 -Disable` 移除本项目规则。重新运行普通 `start-frontend.ps1` 回到仅本机模式。不会配置路由器公网转发。第 3 阶段按用户要求只验收本机浏览器，不新增手机实机验证。

## 配置

`backend/.env` 不提交到版本控制：

| 配置 | 用途 |
| --- | --- |
| DATABASE_URL | `postgresql+psycopg` 连接串，不接受 SQLite |
| UPLOAD_DIR | 默认 `backend/uploads`，相对路径以 backend 为基准；用于持久保存上传的原始图片 |
| APP_TIMEZONE | 默认 Asia/Shanghai；日期统计在后续阶段使用 |
| ALLOWED_ORIGINS | JSON 数组，当前允许本机 5173 来源 |

数据库配置加载不依赖终端当前目录。日期使用 DATE；审计时间使用带时区时间。首次迁移仅建立国家、城市、旅程、停留表，不导入目录或个人数据。

## 验证

```powershell
Set-Location backend
./.venv/Scripts/python.exe -m pytest -q --tb=short
./.venv/Scripts/python.exe -m pip check
./.venv/Scripts/python.exe -m alembic current
./.venv/Scripts/python.exe -m alembic check
Set-Location ../frontend
npm test
npm run build
```

后端 health 成功测试使用独立测试库，断连测试连接本机未监听的 1 端口，不停止共享 PostgreSQL。CRUD 测试在测试库里为每项测试创建临时 schema，保存只释放保存点，最后回滚 schema 与记录，不受测试库已有目录或记录影响。前端使用 Node 内置测试与临时 HTTP 服务，验证 health 成功、数据库 503、非 JSON 代理错误，以及未来默认状态、跨日日期、快照撤销与历史国家代码。

迁移升降级检查同样使用测试库中的临时 schema，不清空已有目录或记录：

```powershell
Set-Location backend
./.venv/Scripts/python.exe scripts/check_migrations.py
```

该脚本固定使用 `travel_journal_test`，在临时 schema 中执行 upgrade / downgrade / upgrade 并整体回滚；不操作 public 数据。不要在开发库或 TasksAgent 库运行 `alembic downgrade base`。日常升级使用 `alembic upgrade head`，不删库重建。

人工检查：创建只含名称与日期的旅程；搜索中文/英文城市，填写停留；取消足迹仍保留在路线；编辑后关闭/前后退分别验证继续与放弃；保存失败保留输入；刷新成功保存的记录应仍存在。本轮浏览器流程使用独立测试后端 8001 与临时前端 5174，截图中明确是测试库记录，完成后已清理。

API 列表返回 `items / total / offset / limit`；旅程列表分页，城市搜索分页，详情加载全部停留分页。时间轴每页 30 天，防止长日期范围一次渲染过多内容；地图包含全部停留。地理目录来源、许可、快照与重导入规则见 [data/README.md](data/README.md)。

## 下一阶段

继续美化其余页面：旅行统计沿用航海图册风格，我的旅程与日记采用花园手稿风格，我的榜单采用星象秘典风格。下一页的顺序尚未指定。选定页面后，先讨论布局、插画和动效，由用户决定是直接修改实现，还是先生成效果图等确认后再对照实现。页面入口、已确认的细节和验收方法见 [UI 美化交接指南](docs/UI_HANDOFF.md)。

## 功能阶段验收与维护记录

第 4 阶段验收见 [docs/STEP_4_VERIFICATION.md](docs/STEP_4_VERIFICATION.md)。本阶段无需新增依赖或数据库迁移。足迹仅使用已到访且计入足迹的停留；国家/城市停留天数取包含首尾的日期并集，旅程数包含全部旅程。主页支持 `?country=JP` 或 `?city=123` 直达详情。地图未包含的小地区仍可经城市点或文字列表访问。

第5阶段验收见 [docs/STEP_5_VERIFICATION.md](docs/STEP_5_VERIFICATION.md)。需迁移至0004（本机已升级），仅追加榜单表；没有新增依赖。统计使用已保存数据，月度到访截止APP_TIMEZONE的今天，范围不改变大洲分布。榜单的旧失效条目允许保留，新加入城市必须具有有效足迹。

第6阶段验收见[docs/STEP_6_VERIFICATION.md](docs/STEP_6_VERIFICATION.md)，含390px适配、空态／失败／上传重试、服务重启持久化和独立数据库恢复演练。代码直接在main，不自动提交。

2026-10-18 第 3 步修订与本机浏览器验收见 [docs/STEP_3_REVISION_VERIFICATION.md](docs/STEP_3_REVISION_VERIFICATION.md)；可选封面需要迁移至 0003，既有旅程默认无封面。手机端只通过左滑露出编辑/删除，不显示省略菜单。本轮未做手机实机验证。

第 3 阶段验收见 [docs/STEP_3_VERIFICATION.md](docs/STEP_3_VERIFICATION.md)。日记支持 JPEG/PNG/WebP，每张至多 10 MiB；上传后还需手动保存文章，失败可逐项重试。移除图片节点或删除日记不会立即删除磁盘文件，以免取消编辑后原图丢失；第一版没有自动孤儿文件清理。后续手动清理需先备份数据库与上传目录，再扫描所有日记正文的 mediaId 引用，核对未引用资源后显式删除。

配套备份恢复操作见[docs/BACKUP_RESTORE.md](docs/BACKUP_RESTORE.md)。保留PostgreSQL原卷；停写后使用`backend/scripts/backup.py create --writes-stopped`备份数据库与原图，`verify`核对hash，`restore`仅创建新的专属数据库和新上传目录，拒绝覆盖个人库。默认`backups/`已被Git忽略，`.env`需另行安全保管；本轮只做隔离恢复演练，没有代替用户创建个人真实备份。

第2阶段验收见[docs/STEP_2_VERIFICATION.md](docs/STEP_2_VERIFICATION.md)。
