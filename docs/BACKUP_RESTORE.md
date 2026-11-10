# 数据库与原图备份、恢复

旅行日志必须配套保存 **PostgreSQL 数据库 + 实际 `UPLOAD_DIR` 中的原图**。只复制数据库、Docker 卷或日记正文，都不能替代这份配套备份。数据库里的 `media.storage_key` 指向磁盘文件，正文的 `mediaId` 和旅程封面指向 media 记录。

以下命令从 `D:\TravelJournal_React` 执行，使用现有虚拟环境和 `tasksagent-postgres-1` 中的 PostgreSQL 18 工具。不停止、重建或删除共享容器和卷，不访问 TasksAgent 业务库。本工具针对本机 `localhost:5432`、专用 `travel_journal` 角色；其他服务器需由管理员按相同流程使用匹配版本的 PostgreSQL 工具。

## 备份前停写

1. 在电脑/手机完成保存，关闭编辑页面。
2. 在所有旅行日志后端终端按 Ctrl+C，停止所有 API 实例、测试后端和导入脚本；暂停任何直接写库工具。前端可停止。**不要停止共享 PostgreSQL 容器**。
   如果服务由助手在后台启动、没有可操作终端，先请助手停止本项目后端实例并确认监听已结束，再运行备份；不要仅关闭浏览器就视为停写。
3. 从停写开始直到备份完成，不上传图片、不编辑记录、不运行迁移或目录导入。备份数据库和复制文件是两个步骤，工具没有跨二者的分布式快照；`--writes-stopped` 是操作者的明确确认，不会自动检测/终止服务。

```powershell
backend/.venv/Scripts/python.exe backend/scripts/backup.py create --writes-stopped
```

成功会输出新目录，例如 `backups/20261102T101500123456Z`。默认输出在项目根 `backups/`，已加入 `.gitignore`。目录以 UTC 时间命名，存在时拒绝覆盖。可加 `--output-root E:/TravelJournalBackups`，仍会创建新的时间目录。退出码非 0 或未显示 `Backup verified` 时，视为失败；保留停写状态排查，使用新目录重试。

每份备份包括：

- `database.dump`：`pg_dump -Fc` 的完整数据库归档，包含地理目录、旅程、停留、图文日记、封面、榜单、media 与 Alembic 版本；不含全局角色/密码。
- `uploads/`：实际 `Settings.upload_dir` 根目录下的 UUID 命名 JPG/PNG/WebP 原图；包括暂未被日记引用的原图，避免误删。当前应用只产生这类平铺文件。临时 `runtime/`、测试上传子目录、浏览器脚本等不纳入备份；不运行任何自动原图清理。
- `manifest.json`：格式版本 1、UTC 日期、源数据库名称、迁移版本、每个相对文件路径/字节数/SHA-256、全部 media 的 id/storage_key/byte_size。工具在备份前拒绝缺失、大小不符或不安全的 media 原图，完成后再次核对备份文件。

`UPLOAD_DIR=uploads` 相对 **backend** 解析，与当前终端目录无关；自定义路径也从 Settings 读取，不能擅自改为固定 `backend/uploads`。如果以后改变文件命名或目录布局，先相应升级工具再备份。

工具通过 Python `subprocess` 的二进制文件流传递归档，**不要用 PowerShell 的 `>` / `Get-Content |` 传输 pg_dump/pg_restore 的二进制数据**。Docker 内使用现有本地 socket 专用角色访问，不把连接串或密码放进命令行和日志。

备份成功后可以重启应用。将整个时间目录复制到另一块磁盘或受保护的离线位置，再运行校验：

```powershell
backend/.venv/Scripts/python.exe backend/scripts/backup.py verify E:/TravelJournalBackups/20261102T101500123456Z
```

校验能检测意外损坏与缺图，不是数字签名，也不证明归档能完整恢复；仍须定期做下面的恢复演练。备份包含个人旅行内容和原图，妥善限制访问；Git 忽略不能代替访问保护或加密。

## 配置另行安全保管

工具**不备份** `backend/.env`、密码、数据库角色、源码或依赖。另行安全保管真实配置与账号信息，不提交 Git、不贴到终端输出或截图。记录所用源码提交/版本、Python/Node/PostgreSQL 版本；保留项目依赖锁文件。换机器时参照 `backend/.env.example` 手工配置新的独立实例和账号，恢复前核对 `UPLOAD_DIR`、时区和来源设置。

## 恢复到全新独立目标

先校验备份，再为此次恢复选择**从未存在过**的数据库名和上传目录。恢复命令不会读取/修改 `.env`，不会切换当前应用，也不包含覆盖选项。

```powershell
backend/.venv/Scripts/python.exe backend/scripts/backup.py verify backups/20261102T101500123456Z
backend/.venv/Scripts/python.exe backend/scripts/backup.py restore backups/20261102T101500123456Z --new-database travel_journal_restore_20261102_check --new-upload-dir D:/TravelJournal_React/backups/restored_20261102_check/uploads
```

安全约束：

- 只允许 `travel_journal_restore_` 开头、后缀为小写字母/数字/下划线、总长不超过 63 的库名；不允许 `travel_journal`、`travel_journal_test` 或 TasksAgent 库作为目标。
- 使用当前容器的管理员 `tasksagent` **仅创建这个新库并收回 PUBLIC 访问**，所有者为 `travel_journal`。之后以 `travel_journal` 执行 `pg_restore --no-owner --no-privileges --exit-on-error`。没有 `DROP`、`--clean`、覆盖或容器管理操作。
- `CREATE DATABASE` 遇到已有库立即失败；上传目标也必须不存在。发生失败时可能留下新空目录或部分恢复的独立库；工具不自动删除，不要改用个人库重试。选择新的名称/路径，并由管理员确认后再手工清理此次失败目标。
- 仅恢复自己信任的备份；数据库归档是可执行的数据库定义，hash 不是其来源认证。

恢复后先在**单独终端、独立端口**启动验证实例，例如：

```powershell
# 连接串沿用受保护 .env，只在 Python 进程内替换数据库名，不打印密码。
$verifyApp = @'
import sys
sys.path.insert(0, 'backend')
from pathlib import Path
import uvicorn
from sqlalchemy.engine import make_url
from app.config import Settings
from app.main import create_app
url = make_url(Settings().database_url.get_secret_value())
settings = Settings(
    database_url=url.set(database='travel_journal_restore_20261102_check').render_as_string(hide_password=False),
    upload_dir=Path('D:/TravelJournal_React/backups/restored_20261102_check/uploads'),
)
uvicorn.run(create_app(settings), host='127.0.0.1', port=8002)
'@
$verifyApp | backend/.venv/Scripts/python.exe -
# 结束验证：Ctrl+C。
```

这段脚本不输出连接串，不修改环境变量或 `.env`；原开发实例保持原配置。

通过 API/独立测试前端验证 health、旅程数、路线、图文正文、封面、榜单与统计；读取实际 `/media/<id>` 并核对原图 hash。**不要先对空目标运行 Alembic 建表再 restore**；归档已经包含结构。恢复后可在指定目标的进程配置下运行 `alembic current/check` 核对版本；只有备份版本低于当前代码时，先完成恢复验证和另一次备份，再升级迁移。

需要正式切换时，先停止原应用、保存旧配置，在受保护 `.env` 中同时切换数据库名和上传目录，再启动并复核。保留旧数据库/原图和已验证备份作为回退；回退同样先停写再同时切回两项配置。恢复后的新增记录不会自动同步回旧库。此文档不授权删除个人库或 TasksAgent 资源。

## 本次实际恢复演练

2026-11-02 已用 `test_backup_drill.py` 创建两个新的 UUID 命名独立库（`travel_journal_restore_src_*` / `travel_journal_restore_dst_*`），执行当前 Alembic 迁移，在源库加入中文旅程回忆、日记正文、图片节点和封面引用，写入一张真实 PNG，完成 dump → manifest 校验 → 新库恢复 → SQL 内容/引用核对 → 图片 SHA-256 对比 → HTTP `/media/1` 原始字节核对。也验证了已有目标库拒绝恢复、缺图拒绝备份，以及 runtime/浏览器脚本排除。最后仅删除本次创建的两个库；图片和备份处于 pytest 临时目录。没有生成个人真实数据备份，没有改动个人库、TasksAgent 表或卷。

普通校验和显式恢复演练命令：

```powershell
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_backup.py backend/tests/test_backup_drill.py -q --tb=short
# 默认跳过 Docker 演练；以下显式启用，会在现有容器中临时创建专属独立库并清理。
$env:TRAVEL_BACKUP_DRILL='1'
backend/.venv/Scripts/python.exe -m pytest backend/tests/test_backup.py backend/tests/test_backup_drill.py -q --tb=short
Remove-Item Env:TRAVEL_BACKUP_DRILL
```

本轮显式演练结果：3 passed；唯一 warning 是现有 Alembic 配置缺少 `path_separator` 的弃用提示。SHA-256 损坏/路径越界拒绝由最小测试覆盖。Docker 访问需要本机正常授权；工具不会自行安装、启动或重建容器。
