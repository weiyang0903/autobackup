# CHANGELOG

## 2026-12-20 - 从生产构建追踪清单中排除运行数据

### 修改
- 为 Next.js 路由、启动钩子和代理设置文件追踪边界，避免将本地账号、会话密钥、调度、历史和备份带入部署清单。

## 2026-12-20 - 增加隔离回归测试、性能对照与技术评审

### 新增
- 增加 `npm test`，使用临时目录和模拟导出进程覆盖认证、调度、文件操作、ZIP 与数据库统计。
- 增加 `npm run benchmark`，支持以 `--baseline` 对比原版历史接口的完整响应和重复轮询耗时。
- 新增 `docs/ENGINEERING_REVIEW.md` 记录实测范围、技术取舍和未覆盖风险。

### 修改
- 同步更新 `README.md` 和各模块文档中的部署、运行与故障处理说明。

## 2026-12-20 - 更新项目内 Next.js 与 ZIP 依赖

### 修改
- 将 Next.js 从 16.4.1 升至 16.5.2，并同步本地依赖锁文件。
- 将 `readdir-glob` 使用的 `minimatch` 限定为 11.0.10，保留 Archiver 8 的 ZIP 接口。
- 将本地测试加载器 `jiti` 声明为直接开发依赖。

## 2026-12-20 - 加固会话签发与账号变更校验

### 新增
- 未设置 `SESSION_SECRET` 时首次签名自动生成本地随机密钥，并将 `data/.session-secret` 排除在 Git 跟踪范围外。
- 密码重置、禁用和角色变更会撤销旧会话，自助改密成功后为当前浏览器重新签发会话。

### 修改
- 代理与 API 复用签名及 Cookie 逻辑，API 按用户文件版本核对账号、角色与会话状态。
- 将密码派生改为异步操作，并在写入账号前重新读取用户列表以处理并发更新。
- 统一处理非法 JSON、字段类型、无效会话和管理员权限错误。

### 删除
- 移除固定的默认会话密钥、重复的代理验签实现以及登录页面展示的默认密码。

## 2026-12-20 - 按备份清单下载和清理文件

### 修改
- ZIP 下载按需读取归档数据并处理取消与中断，清单中的顶层产物缺失时返回 404。
- 物理删除前核对目录、文件类型及历史引用，仅清理所属产物与已空的已知层级。
- 物理删除失败时返回错误并保留历史记录，允许解除占用后重试。
- 本地 JSON 仅在文件缺失时初始化，读取失败、格式损坏或顶层类型错误时保留原文件。

### 删除
- 移除旧版 Archiver 工厂兼容分支和物理删除前提前移除历史记录的逻辑。

## 2026-12-20 - 隔离并发备份并修正体积统计

### 新增
- 记录实际复制的文件夹名称，自动区分同名源目录和同秒导出产生的文件名冲突。

### 修改
- 通过流管道等待导出写入和子进程退出，拒绝空输出并清理失败的临时文件。
- 通过子进程环境传递数据库密码并剔除无需继承的应用凭据。
- 异步复制源目录并按本次生成的文件累计字节，复制失败和定时任务路径失效时写入失败记录。

### 删除
- 移除重复构造历史记录和递归扫描整天备份目录的逻辑。

## 2026-12-20 - 统一调度校验与定时器生命周期

### 修改
- 创建、编辑和执行备份时复用目标校验，检查目录白名单、真实路径、递归包含与数据库名。
- 更新执行时间或星期时重新编译 Cron，拒绝无效时刻、小数星期和未知频率。
- 启动钩子与路由共享进程内任务注册表，启停、删除与重载时销毁失效任务。
- 目录选择器遵循源目录白名单，切换路径时忽略过时响应。

## 2026-12-20 - 减少控制台重复传输与渲染

### 新增
- 历史和调度列表支持 ETag 条件请求，版本未变时返回 HTTP 304。
- 历史表按每页 50 条展示并支持翻页。

### 修改
- 列表复用可见性轮询逻辑，页面隐藏时暂停请求并避免重叠加载。
- 调度表单、用户管理、密码修改和目录选择复用请求处理与弹窗样式。

## 2026-12-20 - 批量查询数据库统计与修正筛选多选

### 修改
- 对可见数据库按库名一次汇总表数与容量，保留空库、原始顺序和无元数据权限时的降级行为。
- 按当前筛选结果判断全选状态，取消全选时保留隐藏项的勾选状态。
- 统一数据库和历史表的容量显示，并支持 TB 和 PB。

## 2026-10-16 - 自动化调度启动机制与时区支持优化

### 新增
- 新增 `src/instrumentation.ts` 接入 Next.js `register()` 启动钩子，在 Node.js 服务端启动阶段自动唤醒定时调度引擎 `initScheduler()`。
- 定时任务调度器新增 `BACKUP_TIMEZONE` 环境变量支持，支持自定义设定任务执行的时区。

### 修改
- `src/lib/scheduler.ts` 新增初始化幂等防重守卫，防止服务热重载或并发调用时重复注册定时器。
- 更新 `docs/SCHEDULED_BACKUP.md` 与 `docs/ENV_CONFIGURATION.md`，同步启动生命周期与时区配置说明。

## 2026-10-16 - 修复数据库导出流异常处理与文件锁竞争缺陷

### 修改
- 修复 `src/lib/dump.ts` 中 `writeStream` 缺少 `error` 事件监听可能引发未捕获异常导致服务退出的隐患。
- 修复 Windows 环境下导出进程退出与文件流关闭不同步导致 `fs.renameSync` 触发 `EBUSY` 文件锁占用错误，实现进程与文件流双重同步关闭。

## 2026-10-16 - 修复历史备份删除空父目录边界与路径匹配缺陷

### 修改
- 修复 `src/app/api/history/route.ts` 递归清理空父目录时硬编码根目录的问题，改为基于备份记录的 `targetDirectory` 动态推导边界，全面支持自定义备份存储路径。
- 优化父目录清理的路径比较逻辑，在 Windows 环境下采用不区分大小写的标准化路径比对，杜绝越界误删。
- 更新 `docs/BACKUP_HISTORY_MANAGEMENT.md` 联动清理边界说明。

## 2026-10-16 - 落地生效目录白名单与会话传输安全环境变量

### 新增
- `src/lib/validation.ts` 新增 `ALLOWED_BACKUP_ROOTS` 与 `ALLOWED_SOURCE_ROOTS` 白名单路径校验函数，在接口层强制拦截非法路径。
- `src/lib/auth.ts` 新增 `COOKIE_SECURE` 解析支持，允许灵活控制生产与局域网部署环境下的 Cookie Secure 传输策略。

### 修改
- 同步更新登录、登出接口与 `src/proxy.ts` 中间件的 Cookie 选项，统一接入安全传输控制逻辑。
- 更新 `.env.example` 补全 4 个关键环境变量与注释，并同步更新 `docs/ENV_CONFIGURATION.md` 与 `docs/AUTHENTICATION_AND_USER_MANAGEMENT.md`。

## 2026-10-15 - 依赖安全升级并清零 npm 审计漏洞

### 修改
- 将 Next.js 从 15.5.25 升级至 16.4.1、`node-cron` 从 3.0.3 升级至 4.6.0、Tailwind CSS 从 3.4.x 升级至 4.3.3，并重新生成依赖锁文件，将 `npm audit` 报告由 14 个漏洞（5 个中危、9 个高危）降至 0 个。
- 按 Next.js 16 规范将全局路由守卫从 `src/middleware.ts` 迁移为 `src/proxy.ts`，同步更新生成的 Next.js 类型声明、TypeScript 配置与动态文件路径的 Turbopack 追踪标记。
- 按 Tailwind CSS 4 规范改用 `@tailwindcss/postcss` 与 CSS-first 主题配置，并同步更新全局样式入口。
- 调整定时任务注册代码以兼容 `node-cron` 4 的 API，并以项目内 TypeScript 类型检查脚本替换 Next.js 16 已移除的 `next lint` 命令。
- 更新 `README.md`、部署文档与认证文档中的框架版本、Node.js 最低版本要求及 `proxy.ts` 文件说明。

### 删除
- 移除不再需要的 `@types/node-cron`、`autoprefixer` 与旧版 `tailwind.config.ts` 配置文件。

## 2026-10-15 - 修复未登录或幽灵会话异常访问控制台功能的认证漏洞

### 修复
- 修复未登录或残留孤儿 Token 用户访问控制台首页时，在无登录态（Header 无用户信息与登出按钮）下仍能查看数据库、调度与历史数据的重大认证隐患。
- 修复 `src/app/api/auth/me` 在用户不存在或已禁用时未清除浏览器 Cookie 的问题：验证失败时主动下发 `Max-Age: 0` 响应头清除 `autobackup_session`，杜绝幽灵会话循环。
- 修复全局中间件 `middleware.ts` 在会话签名校验失败时未清除旧 Cookie 的问题。
- 修复受保护业务接口（`/api/databases`、`/api/history`、`/api/schedules`、`/api/system/status`、`/api/system/browse-directories`、`/api/backup/manual`、`/api/backup/download`）仅依赖中间件且未核验用户实体在存储中是否存在或被禁用的漏洞：统一接入 `verifyAuthenticatedUser` 进行服务端实体状态深度校验。
- 修复前端首页在初始认证检查通过前渲染操作看板的缺陷：增加 `authChecking` 守卫与过渡态，若认证未通过（401）立即执行全页重定向至 `/login`，并在顶部导航栏为未登录状态增加兜底的 "Sign In" 按钮。

### 修改
- 同步更新 `docs/AUTHENTICATION_AND_USER_MANAGEMENT.md`：详述三层纵深防御体系（L1 Edge 中间件签名校验、L2 服务端实体存活核查与孤儿 Cookie 驱逐、L3 前端认证守卫与 401 联动重定向）。

## 2026-10-15 - 定时备份规则支持全量可视化编辑修改

### 新增
- 前端 `ScheduleManager` 组件新增定时规则编辑修改能力：规则列表中新增专属 Edit 按钮（附带铅笔图标与紫色高亮激活提示），点击自动回填该规则全部已有配置（规则名称、数据库多选、源文件夹列表、频率类型、多时间点列表、星期多选及自定义输出路径）。
- 表单支持平滑切换创建/编辑态，提供“Update Schedule”更新提交与一键 Cancel 撤销编辑还原机制。
- 服务端 `PUT /api/schedules` 接口全面升级：扩展支持全量字段更新校验（规则名称非空、数据库名防注入、源目录有效性与防递归死循环、有效时间与星期、Cron 表达式重新编译验证），并在保存后自动通过 `syncScheduleTask` 重新加载活动中的 `node-cron` 定时器。

### 修改
- 同步更新 `docs/SCHEDULED_BACKUP.md` 现行功能文档：补充“编辑修改已有调度规则”完整交互说明、流程图与 `PUT /api/schedules` 全量参数载荷规范。
- 同步更新 `README.md` 核心特性与项目结构说明。

## 2026-10-15 - 全面重构 README 与完善功能文档库规范

### 新增
- 针对 `README.md` 进行全面规范化重构：新增隐私与安全体系（Local-First、RBAC 细粒度权限、scrypt 加盐防碰撞、Web Crypto 会话签名、路径穿透与死循环防御）、详细项目结构树目录、系统备注与运行要求、开源社区致谢致敬名单等七大核心板块。
- 为 `docs/DATABASE_SELECTION.md`、`docs/MANUAL_BACKUP.md` 与 `docs/SCHEDULED_BACKUP.md` 补齐对应的服务端 RESTful API 接口规范、入参载荷与成功响应示例。

### 修改
- 校准 `docs/BACKUP_HISTORY_MANAGEMENT.md` 中无权删除备份时抛出的精确错误文案（与实际 API 保持一致：`Forbidden: Only administrators can delete backup history and files`）。
- 全面完善 `docs/` 下全部现行功能文档（`DATABASE_SELECTION.md`、`DEPLOYMENT.md`、`ENV_CONFIGURATION.md`、`MANUAL_BACKUP.md`、`SCHEDULED_BACKUP.md`、`BACKUP_HISTORY_MANAGEMENT.md`、`AUTHENTICATION_AND_USER_MANAGEMENT.md`）底部的“相关功能文档库”交叉索引导航，形成闭环文档体系。

## 2026-10-15 - 服务端监听端口调整为 3003

### 修改
- 将 Web 控制台服务默认监听端口从 3000 调整为 3003：同步更新 `package.json` 中的 `dev` 与 `start` 脚本命令（增加 `-p 3003`），更新 `.env` 与 `.env.example` 中的 `PORT=3003` 配置。
- 全面更新 `README.md`、`docs/DEPLOYMENT.md`、`docs/ENV_CONFIGURATION.md` 与 `docs/AUTHENTICATION_AND_USER_MANAGEMENT.md` 中所有涉及端口的访问链接、配置字典及故障排查说明。

## 2026-10-15 - 定时备份源文件夹支持可视化目录树浏览选择

### 新增
- 新增服务端本地目录安全浏览接口（`/api/system/browse-directories`）：支持探测 Windows 系统挂载盘符（`C:\`, `D:\` 等）及各层级子文件夹，过滤系统隐藏与受保护目录。
- 新增网页内嵌“目录浏览选择弹窗”组件（`DirectoryPickerModal`）：提供直观的驱动器盘符切换、路径面包屑、返回上一级、目录实时过滤与文件夹双击/单击选择能力。

### 优化
- 优化定时备份规则创建面板中“Source Folders to Backup”交互逻辑：输入框有路径时点击按钮直接添加；输入框为空时点击自动呼出目录选择弹窗供用户点选，输入框内同时配备专属浏览图标。

### 修改
- 同步更新 `docs/SCHEDULED_BACKUP.md` 现行功能文档中关于源文件夹直接输入与可视化点选的说明。

## 2026-10-15 - 修复数据初始化逻辑杜绝自动回填示例假数据

### 修复
- 修复 `safeReadJson` 在业务数据文件缺失时自动从 `.example` 拷贝示例数据导致产生假数据的问题：彻底移除自动拷贝 `.example` 文件的逻辑，当数据文件不存在时严格使用纯净的初始默认值（如历史记录与调度任务初始化为干净的空数组 `[]`），确保用户清空重置或全新部署时绝对不会出现模拟假数据。

## 2026-10-15 - 备份历史与调度状态后台静默实时自动同步

### 新增
- 新增前端 5 秒后台静默轮询机制：在用户停留在页面时，无需手动刷新（F5），后台自动同步 `/api/history` 与 `/api/schedules`，自动备份任务（Scheduled Backup）触发完成后新记录直接无缝实时呈现在表格中。
- 新增页面可见性感知（Page Visibility API）：当浏览器标签页处于后台时自动挂起轮询节省系统资源，切回页面时立即核对一次最新数据。

### 修改
- 优化历史表格与调度规则面板交互体验：静默更新过程完全不触发全屏骨架屏与 Loading 遮罩，杜绝屏幕闪烁；自动同步更新调度规则的上次执行时间（Last run）。
- 同步更新 `docs/BACKUP_HISTORY_MANAGEMENT.md` 与 `docs/SCHEDULED_BACKUP.md` 现行功能文档中的流程与规则说明。

## 2026-09-10 - 修复初始管理员密码哈希与模板有效性

### 修复
- 修复 `data/users.json` 及 `data/users.json.example` 中默认管理员密码哈希值与实际 scrypt 计算结果不一致的问题，校准为初始密码 `admin123` 对应的真实加盐哈希，确保部署后使用 `admin / admin123` 顺利开箱登录。

## 2026-09-10 - 用户登录认证与基于角色的权限控制 (RBAC) 系统

### 新增
- 新增登录认证与安全会话管理：引入基于 Web Crypto HMAC-SHA256 签名的轻量会话机制，通过 HttpOnly、SameSite 严格 Cookie 保证安全通信，未授权请求全站自动重定向至登录页 `/login`。
- 新增双角色权限控制体系（RBAC）：定义 Administrator（系统管理员）与 Operator（操作员）双角色；Operator 可执行手动备份、调度管理、查看与下载 ZIP 备份，但受严格约束——物理禁止删除历史备份与备份文件，无权访问用户管理模块。
- 新增用户管理与自服务密码修改功能：管理员可开通、启用/禁用、重置密码与删除普通操作员账号（内置管理员账号享有防自锁保护）；所有登录用户均可在顶部导航栏自服务修改个人密码。
- 新增数据操作审计追踪：手动备份记录与历史记录中自动注入当前登录用户的真实用户名（`triggeredBy`），实现安全审计可追溯。
- 新增独立技术规范文档 `docs/AUTHENTICATION_AND_USER_MANAGEMENT.md`，并在 `data/` 目录下提供开箱即用的模板 `users.json.example`。

### 修改
- 修改历史记录删除 API（`/api/history`）与表格视图：后端接口严格校验权限，非管理员用户请求删除时拒绝并返回 403 Forbidden；前端根据用户角色自动隐藏操作员界面中的 Delete 按钮。
- 修改全局中间件 `middleware.ts`：保护全站路由与 API 端点，对受保护接口提取用户上下文并通过 Header 传递至下游处理程序。
- 同步更新部署文档 `docs/DEPLOYMENT.md` 与环境变量规范 `docs/ENV_CONFIGURATION.md`，补充默认登录凭证与安全环境变量说明。
- 全面更新 `README.md`、`docs/BACKUP_HISTORY_MANAGEMENT.md`、`docs/MANUAL_BACKUP.md`、`docs/SCHEDULED_BACKUP.md` 与 `docs/DATABASE_SELECTION.md`，补齐权限矩阵约束、触发人审计追溯与各功能模块在登录态下的行为规范。

## 2026-09-10 - Automated Schedules 新建规则取消默认时间与星期预选

### 优化
- 优化定时任务（Schedule Manager）交互体验：移除 Daily 模式默认预设时间（`09:00`）与 Weekly 模式默认预设星期（`Mon`），初始状态保持空白由用户完全自主点选与添加。
- 完善空选状态下的校验拦截与提示文案，支持用户随时自由移除所有时间项与星期项，重置表单时自动清空。

### 修改
- 同步更新 `docs/SCHEDULED_BACKUP.md` 现行文档中的交互流程与规则说明。

## 2026-09-10 - 多数据库手动导出 ZIP 压缩包命名规则优化

### 优化
- 优化 Manual 导出下载 ZIP 文件名生成逻辑：多选数据库时不再取第 1 个数据库作为文件名，而是统一采用 `multiple_{count}_dbs_backup_{id}.zip`（如 `multiple_3_dbs_backup_b_1789001.zip`）格式命名，纯源文件夹备份采用 `{folderName}_backup_{id}.zip` 或 `multiple_{count}_folders_backup_{id}.zip` 命名，语义更准确清晰。

### 修改
- 同步更新 `docs/MANUAL_BACKUP.md` 与 `docs/BACKUP_HISTORY_MANAGEMENT.md` 中关于多库 ZIP 打包命名的规范说明。

## 2026-09-10 - 多数据库独立拆分导出与 ZIP 单包独立存放

### 新增
- 备份引擎新增多数据库独立拆分导出机制：同时勾选多个数据库时，依次为各数据库单独调用 mysqldump 生成各自独立的专属 `.sql` 文件（如 `db1_...sql` 和 `db2_...sql`），并在元数据中记录 `filePaths` 路径数组。
- ZIP 打包下载支持多 SQL 文件并列存放：点击下载包含多个数据库的备份时，同一个 ZIP 压缩包内将并列包含各个独立的 `.sql` 脚本文件与源文件夹。

### 修改
- 历史记录删除与清理逻辑扩展支持遍历删除 `filePaths` 中的所有独立 SQL 文件。
- 同步更新 `docs/MANUAL_BACKUP.md`、`docs/SCHEDULED_BACKUP.md`、`docs/BACKUP_HISTORY_MANAGEMENT.md` 现行文档。

## 2026-09-10 - ZIP 下载精准定向打包与手动备份安全独立删除改造

### 修复
- 修复 ZIP 打包下载混入同目录下其他备份文件的缺陷：重构 `/api/backup/download` 打包机制，严格按被点击备份记录（Record Metadata）精准只添加其专属的 SQL 文件及关联复制文件夹，杜绝同一日期目录下多个 Manual 或 Scheduled 备份被一并打包。
- 修复历史记录物理删除可能误删同日期其他手动备份的问题：重构 `/api/history` DELETE 路由，手动备份仅删除专属 SQL 文件及源文件夹，保留同目录下的其他手动备份文件，并在该日期目录完全变空时才向上递归清理空目录。

### 修改
- 同步更新 `docs/BACKUP_HISTORY_MANAGEMENT.md`，完善记录级精准隔离打包规范与手动/定时安全物理删除规则及错误处理表。

## 2026-09-09 - 修复 ZIP 下载 archiver 模块加载与删除备份空父目录清理

### 新增
- 根目录下新增 `initial.sql` 与 `demo.sql` 测试脚本，支持新服务器快速导入基础库与演示业务数据以进行多库备份测试。
- 新增 `cleanEmptyParentDirectories` 递归清理机制，在删除单次备份后自动向上递归清理空的日期目录及规则专属目录，杜绝磁盘空文件夹残留。

### 修复
- 修复 `archiver` 初始化与打包异常：解决 Archiver v8 ESM 命名导出模式变更导致的 `Failed to initialize zip compression engine` 错误，实现对 Archiver v8 `ZipArchive` 类与历史版本工厂函数（`archiver('zip', ...)`）的双向安全兼容适配，并在 `next.config.ts` 中配置 `serverExternalPackages: ["mysql2", "node-cron", "archiver"]`。

### 修改
- 更新 `docs/DEPLOYMENT.md` 部署指南，补充 `initial.sql` 和 `demo.sql` 的作用、结构与导入使用说明。
- 更新 `docs/BACKUP_HISTORY_MANAGEMENT.md`，完善空父目录向上递归清理流程与异常处理说明。

## 2026-09-09 - 定时调度支持多源文件夹备份与一键 ZIP 打包下载

### 新增
- 定时任务新增支持添加一个或多个源文件夹路径进行递归复制备份。
- 历史记录下载功能升级为使用 archiver 将 SQL 文件与备份文件夹完整流式压缩打包为 ZIP 文件提供下载。
- 新增源文件夹存在性、目录属性、读权限以及防自包含死循环校验函数。

### 修改
- 导出引擎与调度器扩展支持数据库与源文件夹的组合备份与总体积计算。
- 历史记录删除操作升级为递归清理时间点备份目录。
- 重写 docs/SCHEDULED_BACKUP.md、docs/BACKUP_HISTORY_MANAGEMENT.md 现行文档及相关示例模板。

## 2026-09-09 - 备份存储路径多层级精细化归档改造

### 新增
- 手动导出文件结构升级为自动存入 Immediate_Manual_Export/YYYY-MM-DD/ 两级子目录。
- 定时调度文件结构升级为自动存入 scheduleName_id/YYYY-MM-DD/HH_mm_ss/ 三级深度子目录。
- 导出引擎新增规则名称安全转义与多级子目录递归创建支持。

### 修改
- 调度器触发时透传 scheduleId 以精确生成专属归档目录。
- 重写 docs/MANUAL_BACKUP.md、docs/SCHEDULED_BACKUP.md、docs/BACKUP_HISTORY_MANAGEMENT.md 现行文档与 data/history.json.example 模板。

## 2026-09-09 - 备份文件按当天日期创建子目录归档存储

### 新增
- 备份导出引擎新增按当天日期（YYYY-MM-DD）自动创建子文件夹并智能追加写入功能。

### 修改
- 优化 mysqldump 导出路径生成与历史记录元数据结构，文件物理路径和下载逻辑完整适配日期子目录。
- 同步更新 docs/MANUAL_BACKUP.md、docs/SCHEDULED_BACKUP.md、docs/BACKUP_HISTORY_MANAGEMENT.md 现行文档与 data/history.json.example 模板。

## 2026-09-09 - 定时备份调度器可视化改造与多时间点支持

### 新增
- 实现 Every Hour、Daily 与 Weekly 三档全可视化频率配置与交互面板。
- 实现 Daily 与 Weekly 模式下一个或多个具体时间点（HH:mm）自由添加与移除功能。
- 实现 Weekly 模式下周一至周日任意天数自由多选功能。
- 实现单规则多 Cron 表达式自动编译算法与服务端严格格式校验。

### 修改
- 调度器生命周期管理升级为支持单个规则绑定与控制多个活动定时任务实例。
- 调度规则列表展示升级为直观的人类可读描述格式。
- 重写 docs/SCHEDULED_BACKUP.md 现行文档与 data/schedules.json.example 模板。

### 删除
- 移除原有的复杂手写 Cron 表达式输入框与旧版简易下拉预设。

## 2026-09-09 - XAMPP MySQL 自动备份系统初始化与全功能实现

### 新增
- 基于 Next.js、React、TypeScript 与 Tailwind CSS 实现全栈 XAMPP MySQL 自动备份管理控制台。
- 实现 MySQL 数据库自动发现、过滤系统库、多选与实时搜索功能。
- 实现即时手动导出功能，调用 mysqldump 生成带时间戳的 SQL 文件并支持自定义保存路径与临时文件原子写入保护。
- 基于 node-cron 实现周期性自动备份调度引擎，支持常用预设周期与自定义 Cron 表达式。
- 实现备份历史记录审计与管理，支持一键浏览器流式下载 SQL 文件与物理文件联动清理。
- 建立本地 JSON 数据持久化体系并提供对应的 .example 模板文件与 Git 忽略配置。
- 新增 docs 目录下的完整功能文档库与包含开发模式及生产模式的 DEPLOYMENT.md 部署指南。
