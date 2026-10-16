# 第 1 阶段环境核实与验收

日期：2026-10-13（Asia/Shanghai）。第 1 阶段仅完成基础贯通，未实现后续业务功能。

## PostgreSQL 复用结果

- Docker 引擎恢复后，原 PostgreSQL 容器仍是 Exited (255)，已启动现有容器。
- 实际服务版本 PostgreSQL 18.6，容器 `tasksagent-postgres-1`，宿主机端口 5432。
- 卷 `tasksagent_tasksagent-postgres`，挂载 `/var/lib/postgresql`；没有重建或替换。
- 原 `tasksagent` 数据库 12 张业务表清单在操作前后数量一致，本阶段没有向该数据库发出写操作。
- 新账号 `travel_journal` 的 SUPERUSER、CREATEDB、CREATEROLE、REPLICATION 均为 false。
- 该账号对 TasksAgent 业务表拥有 SELECT/INSERT/UPDATE/DELETE 权限的表数为 0。
- 新建独立开发库 `travel_journal` 与测试库 `travel_journal_test`，所有者均为专用账号。
- 密码随机生成并仅写入忽略的 `backend/.env`，未输出明文；原账号密码未读取或改动。

## 验收证据

| 项目 | 结果 |
| --- | --- |
| PostgreSQL readiness | accepting connections |
| 专用账号宿主机 TCP | health 真实查询成功 |
| 测试库迁移 round trip | upgrade / downgrade / upgrade 成功 |
| 模型与迁移一致性 | Alembic check 无新升级操作 |
| 开发库迁移 | 0001 (head) |
| 后端测试 | 2 passed，无弃用警告 |
| 前端 HTTP 测试 | 成功、503、非 JSON 代理错误三个场景通过 |
| TypeScript 与生产构建 | 通过 |
| pip check | No broken requirements found |
| 后端直接 health | status=ok, database=connected |
| Vite /api/health 代理 | status=ok, database=connected |
| 浏览器连接与重试 | 停止本项目后端显示失败；恢复并重试显示数据库已连接 |
| 布局 | 390px 手机与 1280px 电脑视口无横向溢出，导航可用 |

前端、后端精确依赖版本以仓库 lockfile 为准。服务当前只监听 127.0.0.1；手机实机访问、防火墙配置和业务 CRUD 属于第 2 阶段。

## 已处理的环境问题

1. Docker 普通沙箱访问命名管道被拒绝，正常权限检查成功。
2. 旧 pip 在 Windows 自动代理下错误使用 HTTPS 代理协议；只对安装进程设置本机 HTTP 代理后下载成功，未关闭 TLS 校验。
3. 沙箱 ensurepip 临时目录访问拒绝；正常权限下补齐项目虚拟环境。
4. 普通沙箱中的后端测试进程未返回；正常权限下真实连接与测试通过。
5. 当前 Starlette 测试客户端弃用 httpx；测试依赖改用它支持的 httpx2。
6. 停止后端后 Vite 可能返回空的非 JSON 500；前端已转换成中文服务不可用提示，有回归测试。

运行命令与配置见 [README](../README.md)。
