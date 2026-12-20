# 环境变量与配置项规范 (ENV_CONFIGURATION.md)

本文档说明本系统所有的环境变量配置项、数据存储方式、校验规则与错误处理机制。

---

## 1. 功能概述

系统通过根目录下的 `.env` 文件统一管理与底层 XAMPP 环境、MySQL 实例通信所需的连接参数及运行环境配置。同时提供 `.env.example` 供版本控制提交和新环境初始化使用。

---

## 2. 配置项字典

| 配置变量名 | 默认值 | 必填 | 说明 |
| :--- | :--- | :--- | :--- |
| `DB_HOST` | `127.0.0.1` | 是 | XAMPP MySQL 数据库主机地址，通常为本机 `127.0.0.1` 或 `localhost`。 |
| `DB_PORT` | `3306` | 是 | XAMPP MySQL 监听端口，默认为 `3306`。 |
| `DB_USER` | `root` | 是 | 连接 MySQL 的用户名，XAMPP 默认超级用户为 `root`。 |
| `DB_PASSWORD` | *(留空)* | 否 | MySQL 用户密码。XAMPP 默认安装时 root 密码为空。 |
| `MYSQLDUMP_PATH` | `C:\xampp\mysql\bin\mysqldump.exe` | 是 | XAMPP 原生提供的 `mysqldump` 可执行文件绝对路径。 |
| `DEFAULT_BACKUP_DIR` | `./backups` | 是 | 默认备份文件存放目录。支持相对路径或系统绝对路径（如 `D:\backups`）。 |
| `ALLOWED_BACKUP_ROOTS` | *(留空)* | 否 | 允许创建备份的合法磁盘根目录白名单（多路径以 `;` 分割）。配置后，所有备份目标目录必须位于其中。 |
| `ALLOWED_SOURCE_ROOTS` | *(留空)* | 否 | 允许定时任务读取并归档的源文件夹根目录白名单（多路径以 `;` 分割）。配置后，所有源文件夹必须位于其中。 |
| `BACKUP_TIMEZONE` | 系统本地时区 | 否 | 定时任务调度器所使用的时区（如 `Asia/Kuala_Lumpur`、`UTC`）。 |
| `PORT` | `3003` | 否 | Web 控制台服务端监听端口。 |
| `SESSION_SECRET` | `data/.session-secret` | 否 | 缺省时自动生成 32 字节随机密钥并在本地保存。生产环境建议显式提供至少 32 字符的随机值，变更后需重新登录。 |
| `INITIAL_ADMIN_PASSWORD` | `admin123` | 否 | 首次初始化创建 `admin` 账号时的初始密码（若已有 `data/users.json` 则忽略）。 |
| `COOKIE_SECURE` | `false` | 否 | 是否启用仅 HTTPS 传输会话 Cookie（`secure: true`）。仅在以 HTTPS/SSL 协议对外提供服务时设为 `true`。 |

---

## 3. 工作流程与加载机制

1. **环境初始化**：
   - Node.js 启动时由 Next.js 自动加载 `.env` 内容至 `process.env`；
   - 服务端库通过统一入口 `getDbConfig()` 获取配置。
2. **连接自检**：
   - 用户打开 Web 页面或点击 Refresh 时，后端 API `/api/system/status` 执行 `connection.ping()` 测试连通性；
   - 同时校验 `MYSQLDUMP_PATH` 指向已有文件。
3. **安全与 Git 保护**：
   - 真实含有密码或环境专有路径的 `.env` 纳入 `.gitignore`；
   - 仓库仅跟踪不含敏感信息的 `.env.example`。

---

## 4. 业务规则与边界约束

1. **零外部数据库依赖**：
   - 系统的配置（`config.json`）、定时规则（`schedules.json`）、用户与权限账户（`users.json`）和备份历史（`history.json`）全部保存在 `data/` 目录下；
   - 严禁向用户 MySQL 内部创建配置表，杜绝因 MySQL 停机导致备份系统自身崩溃的死锁问题。
2. **原子写入安全**：
   - 对 `data/*.json` 的写入统一采用原子文件重命名机制（先写入 `.tmp` 临时文件，再重命名替换）。只有文件缺失才会初始化，读取失败、JSON 损坏或顶层类型不符时停止更新并保留原文件。
3. **数据初始化纯净化规则**：
   - 首次部署或用户清空重置 `data/*.json` 数据文件时，系统严格使用空数据初始值（如 `history.json` 和 `schedules.json` 初始化为空数组 `[]`，`users.json` 由内置逻辑安全创建初始管理员），绝不自动从 `.example` 拷贝业务示例假数据，保证全新环境 100% 干净。

---

## 5. 错误处理与用户提示

| 异常情况 | 错误代码/现象 | 系统处理与界面提示 |
| :--- | :--- | :--- |
| **MySQL 未启动** | `ECONNREFUSED` | 界面顶部红框提示："Cannot connect to MySQL at 127.0.0.1:3306. Please make sure MySQL is started in XAMPP Control Panel."，阻止执行导出操作。 |
| **密码错误** | `ER_ACCESS_DENIED_ERROR` | 界面提示访问被拒绝，提示检查 `.env` 中的 `DB_PASSWORD`。 |
| **mysqldump 路径不存在** | 文件不存在 | 状态栏显示 "mysqldump Not Found"，并在导出时明确拦截提示路径错误。 |
| **`.env` 文件缺失** | 变量为空 | 自动回退至默认安全配置（`127.0.0.1:3306`, `root` 无密码）。 |

---

## 6. 相关功能文档库

- 📖 [docs/DEPLOYMENT.md](DEPLOYMENT.md) - 开发模式与生产模式部署指南
- 🔐 [docs/AUTHENTICATION_AND_USER_MANAGEMENT.md](AUTHENTICATION_AND_USER_MANAGEMENT.md) - 用户登录认证与权限控制 (RBAC)
- 🗄️ [docs/DATABASE_SELECTION.md](DATABASE_SELECTION.md) - 数据库检索与多选功能
- ⚡ [docs/MANUAL_BACKUP.md](MANUAL_BACKUP.md) - 即时手动导出备份功能
- ⏰ [docs/SCHEDULED_BACKUP.md](SCHEDULED_BACKUP.md) - 定时自动备份调度功能
- 📂 [docs/BACKUP_HISTORY_MANAGEMENT.md](BACKUP_HISTORY_MANAGEMENT.md) - 备份历史与文件管理功能
