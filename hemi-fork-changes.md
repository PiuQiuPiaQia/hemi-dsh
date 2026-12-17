# Hemi fork 改动账本（hemi-fork-changes）

本账本记录上游原有文件的修改、原因与合并核对项；实施要求以 [Hemi 二开约束](docs/defensive-patterns/hemi-fork.zh.md)为准。Hemi 自有文件登记在建包记录中，与上游原有文件的修改分开。

**⚠️ 关键规则（踩坑实证）：凡通过 preset 行 / patch 行引用的插件（含 host 工具包），其包名必须出现在 `packages/bundle/web-app/package.json` 的 dependencies（resolver manifest）里，否则行解析失败、会话创建报 `agent-preset/invalid: <id>: never started`（构建门禁不拦此错，只在运行期暴露）。**

<a id="hemi-customization-isolation"></a>
## Hemi 定制归属与上游合并

普通 SSD 工作目录在 `pnpm-workspace.yaml` 使用 `storeDir: .pnpm-store` 与 `packageImportMethod: copy`，缓存随项目保存，不依赖挂载映像或全局配置。ExFAT 开发目录的 Git hooks 安装由 `scripts/install-lefthook.mjs` 处理：排他创建的锁先写入并同步，再记录稳定的文件身份；FSKit 在分配文件数据后可能更换临时 inode。锁释放仍核对设备、inode 和随机所有者记录，拒绝删除被替换的锁。安装发生在插件启动之前，因此该通用文件系统修复保留在上游脚本；合并上游时核对锁发布顺序、并发安装与替换锁的回归。

当前归属与合并核对以本节为准；下方日期条目保留实施记录。

原版 `dsh-pocket`、`dsh-mnemon` 和 `dsh-native-browser` 的预装归 [Hemi profile 适配器](packages/hemi/customizations/release/desktop-plugins.mjs)。[CLI 解析清单](apps/cli/package.json)使用固定 npm 依赖，让生产闭包随包携带原版，并让既有插件管理器正确识别安装归属；其他 profile 只携带、不自动启用。[Desktop profile 准备](apps/desktop/src/project-manager.ts)在现有锁内一次性选择 bundle，标记与选择同一原子写入，已有配置和停用决定保留。上游初始化没有 Hemi 默认项迁移入口，因此保留该窄接入；恢复不会重新开启插件。[插件页](packages/client/ui-plugin-manager/src/client/PluginManagerPage.tsx)只补通用 installation 来源的可见性，使预装第三方包关闭后仍可管理，不改变官方分类、卸载或更新权限。[CLI 发布清单](apps/cli/package.json)将 [Pocket 原始许可证及完整对应源码](apps/cli/third-party/dsh-pocket/README.zh.md)随 npm 包携带，覆盖 Desktop 和 SDK 的共同分发闭包；[桌面打包](apps/desktop/scripts/prepare-dsh.ts)在完整性封存前另行镜像到运行时顶层，通知检查仅允许 dsh-pocket 的 GPL-2.0 精确组合。浏览器插件沿用原版连接向导，不在启动时配置 Chrome；[Desktop profile 测试](apps/desktop/tests/project-manager.spec.ts)覆盖从两个预装项升级及保留手动安装的启停选择，[Web 回放](apps/web/tests/hemi-preinstalled-plugins.e2e.ts)核对浏览器侧栏入口和预装开关，并要求预装 dsh-mnemon 的全部启用条目到达 `active`。安装优先于 profile 本地副本，因此固定版本与运行时不兼容时，用户自行安装的新版不会生效；合并上游时核对一次性默认选择、用户关闭与恢复、安装包闭包及源码版本／摘要，并重新评估固定版本对当前 Cordis 的兼容性，不能改成启动联网安装或复制上游业务源码。

[共享 Client 构建预设](packages/client/tsdown.client.ts)在 source face 从实际存在的 index.ts／index.tsx 选择入口，artifact face 继续使用已编译 JavaScript。两个 Hemi 模型界面的入口包含 JSX，而原预设只认识 index.ts，导致真实许可证依赖披露无法读取它们；修复不增加独立入口配置。验证由 [TSX 与缺失入口回归](scripts/client-bundle-purity.spec.ts)、[浏览器依赖分析](scripts/browser-bundled-externals.spec.ts)和实际通知再生成覆盖。合并上游时优先采用等价 source-entry 支持，保留构建面分离。

Hemi 不再提供自研记忆工具、设置编辑器、记忆上下文、压缩交接和退出摘要；Desktop 的记忆能力由预装原版 dsh-mnemon 提供。Web 组合与标准预设移除旧条目及依赖，聚合编译、目录生成器和 Python 运行时依赖同步撤销。已发布的摘要事件声明由 [routing 历史类型](packages/hemi/routing/src/legacy-memory-events.ts)保留，原用量投影继续只读处理历史记录，不改写已有 Session 或投影缓存。旧 `hemi-memory/` 文件及其备份支持保留，迁移影响见[升级指南](docs/upgrade-guide/v0.2.2-rc.1/hemi-memory-removal/guide.zh.md)。合并上游时核对旧条目没有被重新挂载，新的默认记忆能力仅来自预装原版插件，以及旧会话用量和备份仍可读。验证包含 44 项备份测试、11 项历史用量测试、routing 包类型检查、真实设置页与旧文件字节保留回归，以及角色委派工具目录和两份历史用量的无密钥回放；录制 Session 文件保持不变，只移除工具目录中的四项旧工具。`test:docs` 的 21 项检查通过。完整产物构建和 Host 聚合检查受到并行 vvcode 改动的类型错误阻塞，浏览器验证使用现有构建产物和当前组合，未更新用户安装的应用。

SSH 会话断线提示归 [ssh-servers-ui](packages/hemi/ssh-servers-ui/README.zh.md)，复用输入区插槽和普通消息发送流程。[Session Controller](packages/api/session-controller/src/index.ts) 在显式执行目标分离后用持久化 header 确认目录成员身份，客户端保留摘要原有的 Agent 可用性。执行 provider 以通用错误类型报告连接失败，Session Controller 将其映射到现有的执行环境不可用错误。现有移除通知无法表达历史仍可读，也无法传递执行连接失败。合并上游时核对断线时保留历史和草稿、重连仍使用同一执行目标，以及真正移除会话时侧栏正常更新。

桌面「保持电脑运行」开关归 [DesktopKeepAwake](apps/desktop/src/keep-awake.ts) 与 [通用设置行](packages/client/ui-settings-general/src/client/DesktopKeepAwakeRow.tsx)。[主进程](apps/desktop/src/main.ts)在启动读取偏好时载入单个 `prevent-app-suspension` 电源断言，[设置文件](apps/desktop/src/settings-file.ts)为 `keepAwake.enabled` 增加独立校验的 loose 节；[IPC](apps/desktop/src/ipc.ts) 与 [preload](apps/desktop/src/preload-app.ts) 按既有 updates 通道三件套暴露读取、写入与变更。上游主进程、设置文件与 preload 原无电源断言入口，因此保留窄接入，不复制 Electron powerSaveBlocker 状态。开关默认关闭，缺字段或无效字段时保持关闭并显示读取错误，写入失败状态不变；屏幕熄灭、合盖与手动睡眠不受影响。验证由 keep-awake、settings-file、preload、main-startup 单测与[真实浏览器场景](apps/web/tests/desktop-keep-awake.e2e.ts)覆盖。合并上游时核对启动载入顺序、IPC 通道名、loose 校验语义与 UI 失败提示。

发布校验保留上游 `V17` 日志锚点及 Web `cordis` 预设 ID 的语义，[rescope 校验](scripts/rescope-vendor.ts)不将产品数据当作包名，也不放宽模块导入重置。SSH provider 随默认 Desktop 工作区使用，不再登记为非默认可选包；遥测 exporter 仍按默认禁用行登记为可选，不改变隐私行为。[发布文件约束](scripts/check-workspace-constraints.ts)闭合 SSH 密码共享块与八语言元数据，Hemi 定制包仅发布实际运行的 release adapter，不携带需要仓库源码的图形生成器。合并上游时核对日志锚点、预设 ID、默认组合可达性及发布闭包，不能通过启用遥测或跳过检查来消除校验错误。SSH 密码夹具仅使用 `ssh2` 的纯 JavaScript 实现，其可选原生加速与 CPU 探测构建在 pnpm 中明确禁用，严格依赖构建策略保持开启。

SSH 工作区显示身份归 [Hemi 命名器](packages/hemi/ssh-servers/src/workspace-title.ts)，不写回持久标题。侧栏、选择器及已选按钮依据通用执行引用使用共享地球图标，本机目录保留文件夹图标，不通过名称或路径猜测环境，也不新增图形资源。[Workspace BFF](packages/api/workspace-controller/src/feed.ts) 仅增加通用只读 `displayTitle` 提供者，供侧栏、下拉、搜索和已选入口一致消费；[会话摘要](packages/api/session-controller/src/list.ts) 保留真实 header 的 `executionTarget`，[本地应用入口](packages/client/ui-open-in-app/src/client/native-paths.ts) 据此决定是否展示原生操作，不按路径猜环境。上游目前无对应显示投影扩展，因此保留该窄扩展，SSH 命名规则仍只在 Hemi 插件内。验证覆盖既有工作区、自定义标题、连接改名／删除、同名同路径服务器、同名本地目录、菜单元数据及注册撤回；合并上游时核对显示字段与原始重命名字段分离、流和 unary 投影一致，以及本地工作区的原有行为。

[Desktop 拖出解析](apps/desktop-host/src/file-drag.ts) 按实时或冷态 Session header 获取执行租约，在所选文件系统中完成读取授权与 Host 映射检查；没有映射时让既有字节下载回退处理，不借用同名本机文件。该通用原生边界必须在 Desktop Host 内实施，不依赖 Hemi 界面隐藏操作。13 项真实文件测试覆盖同路径内容碰撞、可映射 provider、取消、断连、租约释放及本地行为；合并上游时核对其与 Session 文件操作的执行身份语义及原生摘要复核保持一致。

SSH 密码记忆的业务与凭据生命周期全部归 [ssh-servers](packages/hemi/ssh-servers/README.zh.md)，复选框与失败提示归 [ssh-servers-ui](packages/hemi/ssh-servers-ui/README.zh.md)；不改变上游凭据文件格式。[Cordis 目录生成器](scripts/gen-cordis-catalog.ts)仅登记两个 Host 内部协作类型的文档归属，因为通用类型引用检查必须认识公开服务方法所用类型。已用原生 askpass 进程和真实本地凭据文件验证选择保存、重用、拒绝回退与删除竞争；合并上游时核对类型登记和生成接口，不将密码值扩展到客户端或日志。

自动摘要超限后的分段策略归 [Hemi routing 插件](packages/hemi/routing/README.zh.md)。[压缩服务](packages/compaction/compaction/src/index.ts)声明通用恢复事件，[原生压缩后端](packages/compaction/compaction-basic/src/index.ts)在失败事务闭合后派发。现有同步摘要错误钩子仍在锁内，无法启动另一段摘要；新事件按压缩服务隔离组派发，原生后端继续拥有检查点和请求重试。[标准预设](packages/bundle/web-app/presets/standard.patch.yml)加载 Hemi 策略，[打包门禁](scripts/check-workspace-constraints.ts)登记插件入口。无密钥回放覆盖普通请求和首次摘要均超限后，较小区间成功落盘并继续原请求。合并上游时核对事务闭合时机、事件隔离、取消与重试归属，以及上游是否提供等效的分段恢复。

SSH 连接、helper 配置及不可变目录目标快照归 [ssh-servers](packages/hemi/ssh-servers/README.zh.md)，持久连接菜单、表单和远端目录选择归 [ssh-servers-ui](packages/hemi/ssh-servers-ui/README.zh.md)。`client/ui-workspace` 只增加通用 `sidebar.workspaces.add.actions`、`conversation.hero.workspace.add.actions` 和 `conversation.hero.workspace.connections` 插槽及占用检查，不导入 SSH 代码；连接占用方只在普通准入返回真实 Workspace id 后调用父选择器的 `onPicked`。侧栏仅列目录 Workspace 与会话，不列已保存服务器；没有扩展时保留原生目录直达与快捷键。[Menu](packages/client/ui-primitives/src/Menu.tsx) 的通用 `footerChildren` 将扩展添加行固定在原生添加操作之后。[Client Workspace 准入](packages/api/workspace-controller/src/client/service.ts)使用与 Host 相同的请求类型，不丢失显式执行引用。Desktop 默认组合连接、目录和 UI 三个入口，其他 profile 按需启用；解析依赖、编译源码路径及服务和 DTO 的生成器归属同步登记。密码、私钥口令及首次主机信任由 Hemi SSH 原生 askpass 提示处理；只有用户勾选的目标主机密码在认证成功后通过 DSH 凭据服务保存，其他响应不持久化；通用 ssh.Config 仅增加借用已认证控制套接字的窄扩展，缺失套接字不回退到新连接，消费者释放 helper 会话时，共享主连接由认证所有者继续管理。目录界面仅保留路径、上一级与目录行，无手填路径提交／浏览／重复重试表单。仅保存连接不建立 SSH；添加或编辑时可浏览并保存首选远端目录，空路径由远端账号的真实 HOME 解析。目录浏览只使用 OpenSSH，不要求 Node 或部署文件；打开目录时才自动准备随包执行文件到应用自有缓存。UI 不提供内部执行环境配置表单或写入入口，不修改用户 SSH 配置，不猜测远端路径。右键操作保留父连接列表，删除前仍确认；通用 Menu 仅在另一个菜单持焦时让出 Escape，不改变无焦点时原有关闭行为。浏览携带所选服务器与 helper 版本，确认目录沿用成功浏览帧的版本；版本漂移在 SSH 启动前拒绝，不能在同名目录间悄然切换主机。关闭和重连抑制迟到导航，已发出的 Workspace 写入结果不明时要求核对列表；卸载先等待消费者结束再撤回 Remote。合并上游时核对插槽声明与撤回、菜单关闭和焦点、权限、版本冲突、目标引用透传、原生目录行为及异步取消；真实 SSH、完整 profile 执行恢复和已安装桌面包分别验收。远端 helper 产物默认随包发布：Hemi 自有构建器 [packages/hemi/ssh-servers/build/remote-helper.ts](packages/hemi/ssh-servers/build/remote-helper.ts) 以 tsdown 打包宿主 `packages/ssh/ssh/lib/helper.js`（源码装饰器未降级，不可用 src 入口；stub tsconfig 无 paths，依赖全部内联、node-pty 留外置且有意缺席），字节复制 PTC 引导，逐文件 SHA-256 写入 `lib/remote/manifest.json`，并拒绝静态 `@deepseek-ai/*` 导入以保证可移植。tsdown workspace 并发构建无顺序保证，故 [scripts/build.ts](scripts/build.ts) 在 host-bundle 后增加显式 `hemi-remote-helper` 门禁；产物经包 files 与 [check-workspace-constraints](scripts/check-workspace-constraints.ts) 白名单（含共享 `lib/spec-*.js` 块）发布，产品运行不需要 `DSH_HEMI_SSH_HELPER_DIR`（该变量仅供源码测试）。测试侧构建入口 `tests/support/remote-helper-build.mjs` 复用同一构建器。合并上游时核对门禁排序、清单哈希闭环、包 files 与白名单一致及构建器路径。

[DSH SSH 协议](packages/ssh/ssh/src/protocol.ts)在已认证的 SSH exec 通道内复用管理 RPC 与带独立流控的子进程数据。客户端与 helper 的协商、分帧、流预留及进程生命周期由通用 SSH provider 共同拥有，现有插件入口无法单独替换这些私有协议步骤。Hemi 管理的旧 helper 由 [SSH 工作区插件](packages/hemi/ssh-servers/src/workspaces.ts)在恢复时升级到当前包的内容寻址产物，执行目标继续使用原服务器与目录。验收使用 Hemi Electron 的 Node 模式连接关闭 TCP 与 Unix 套接字转发的真实本机 sshd，覆盖 Bash、远端搜索、PTC、PTY、stdout 暂停时的控制与取消，以及旧目标恢复。合并上游时核对协议版本、接收窗口、控制请求在 stdout 阻塞时的进展、两端关闭以及已保存目标的恢复。

会话执行域由 [Session 元数据](packages/core/session/src/types.ts) 的通用 `executionTarget` 引用区分，不能仅凭目录路径或 Agent preset 判断本地与远端。[Session](packages/core/session/src/index.ts) 保留引用，普通 fork 继承它；[header 校验与构建](packages/core/session/src/validation.ts) 在创建、fork 与恢复时准入并冻结该引用；[当前格式校验与编解码](packages/session/session-format-v3-to-v4/src/codec.ts)、[格式公共类型](packages/session/session-format/src/types.ts) 和 [JSONL](packages/session/session-persistence-jsonl/src/format.ts) 在创建、header-only 查询与冷恢复中保留该引用，不改历史 V2 编解码器或已接受的格式记录。[Agent 创建参数](packages/core/agent/src/index.ts) 显式携带目标；[AgentLoop](packages/core/agent-loop/src/index.ts) 在创建 writer 或恢复语义修复前拒绝不可用目标，避免把远端目录交给 Host 执行。验证包括 166 项 Session、格式、存储与恢复回归，以及真实改动前 V4 构建读取完整和 header-only 新目标文件时拒绝且不改字节、本地文件仍可读的负控。合并上游时核对元数据拷贝链、旧读取器拒绝行为、恢复修复顺序与 fork 继承；该引用本身不触发 SSH 连接或授予凭据。

执行域绑定由 [Core Session 注册器](packages/core/session/src/execution-providers.ts) 管理 effect-owned provider 与 lease，Agent API 委托同一注册表，目录消费者无需创建 Agent，也不形成 Workspace→Agent 的依赖环；[AgentLoop](packages/core/agent-loop/src/index.ts) 在持久化前取得 lease，将执行服务绑定到保留 Core 依赖来源的上下文，并在 Agent scope 停稳后释放，目标失效时停止 Agent 而非回退。[预设注册器](packages/preset/agent-preset-registry/src/index.ts) 以声明版本与实际 realm 实例保留远端代际，在 Core-bound base 上明确注入 Loader，不从 Agent scope 激活共享树；最后一个远端消费者先释放代际再释放 lease。[工作目录](packages/session/working-directory/src/index.ts) 保持单服务与单投影，文件操作按 Agent 上下文选择 fs，不用 Host 兜底。[SSH 连接](packages/ssh/ssh/src/index.ts) 接受独立 username、port、identityFile 和 IPv6，并以 argv 传给 helper 的 SSH exec 会话，保留 BatchMode、严格 known-host 与不转发 agent 的约束。此处均为通用能力，不嵌入服务器列表或 SSH 工作区业务分支；Hemi 目录工作区的业务 provider 由自有插件提供，UI 行为与真实执行分别验收。合并上游时核对 acquire 取消与晚到释放、provider 撤销、依赖来源、代际缓存生命周期、同执行域目录检查及借用主连接和独立 exec 的参数一致性。

[Workspace](packages/workspace/workspace/src/index.ts) 以通用执行引用与物理路径联合判断目录归属，id 仍由注册表独立生成；领域版本 3 兼容读取版本 2，旧构建拒绝新版本。冷态目标头部只恢复已有登记，不联网或凭头部创建新远端 Workspace。目录准入与状态使用相同 provider lease，绝不把目标路径交给原生 Host 文件系统。[Workspace BFF](packages/api/workspace-controller/src/feed.ts) 投影并传递引用；[Session BFF](packages/api/session-controller/src/agent.ts) 从真实 Workspace 继承引用，按目录与目标共同约束空 Session 复用。上游用 Host `fs` 规范化新 header 的 cwd，而 Host 可能把远端目录写法解析到别处（macOS 的 `/home` 链接），因此带目标的 Session 目录只经其执行环境的 lease 文件系统解析后记录，绝不在 Host 上解析或创建，命名复用只比较记录的写法；目录 lease 保持到 Agent 自己获取执行环境之后，两者共用一个执行实例。验证覆盖控制器单测和真实 sshd 加 Web profile 的验收：Host 把工作区写法解析到别处时，会话仍记录远端目录并挂接。合并上游时核对格式拒绝、联合唯一性、离线成员恢复、provider 关闭次序、BFF 拷贝、创建／fork／恢复链，以及 `SessionHeader.cwd` 规范化方式的改动，保持 SSH 业务只在 Hemi 插件中。

带执行目标的 Session，其目录只在自身执行环境内解析。工作区文件搜索在[文件预览](packages/api/workspace-files/src/index.ts)中改走同一租约，根目录、列举进程与该环境的 ripgrep 都取自目标侧，宿主打包的 rg 只作为本机回退；[项目指令链](packages/context/agent-instructions/src/index.ts)在目标侧读取，用户全局指令文件仍留在 DSH 宿主。[变更摘要](packages/deliverables/workspace-changes/src/index.ts)对这类 Session 不记录，因为快照依赖宿主文件系统与 git，会把同名宿主目录当成会话改动；[项目技能](packages/skill/tool-skill/src/index.ts)不再扫描宿主同名项目，只保留已安装与内置技能。两类宿主写入改为明确拒绝：[计划任务](packages/schedule/tool-schedule/src/index.ts)的 `new_once`、`new` 目标与[页面创建](packages/extensions/creation-recommendations/src/index.ts)的 Create，分别返回 `invalid_rule` 与 `unavailable`，因为任务记录不保存执行引用、页面源码也只会在宿主生成。验证覆盖六个包各自的目标侧单测与宿主未被调用的断言；合并上游时核对上述调用点是否仍以 `executionTarget` 判定、拒绝码是否进入模型可见 schema，以及上游是否已提供按执行环境读取的实现以便收回本补丁。

[shell 环境](packages/shell/shell-env/src/index.ts)按通用目标引用省略部署 Host 的 home/profile 目录变量，不猜远端替代值。[沙箱策略](packages/sandbox/sandbox-policy/src/index.ts)保持单一投影归属，显式目标不继承部署额外可写根，无 Agent 调用使用 provider 已验证的目标目录；[sandbox 定义](packages/sandbox/sandbox/src/index.ts)、[Bash](packages/shell/bash-sandbox/src/index.ts)和 [PTC](packages/ptc-runtime/ptc-runtime-node/src/execution.ts)传递同一组通用目标坐标。SSH 的 [FS](packages/ssh/fs-ssh/src/index.ts)每个修改操作及 [sandbox](packages/ssh/sandbox-ssh/src/index.ts)包装操作拒绝附带默认环境额外根的策略，包括调用方提供与批准重试的策略。连接与池保留实际目标身份，池键包含目标 id，避免不同引用共享错误元数据。[subprocess 定义](packages/subprocess/subprocess/src/index.ts)接受普通命令或随包资源：本地 provider 求值惰性本地定位函数并验证可执行性，SSH provider 只解析远端逻辑命令；[搜索](packages/fs/tool-fs-search/src/search-core.ts)不再把 Host rg 路径作为远端 argv。合并上游时核对同机打包资源、远端 PATH 缺失拒绝、目录与权限命名空间、无 Agent 调用、只读批准升级及原有默认部署行为。

[文件预览](packages/api/workspace-files/src/index.ts)从同一 Session header 保留根目录与执行引用；进程内 `WorkspaceFileScope` 的执行字段必填，默认环境显式为 undefined，避免直接调用方丢失身份。读取持有对应租约至 I/O 结束，变更流持有至 watcher 关闭；不支持远端 watch 时明确拒绝而非监听 Host。[Office 源读取](packages/document/office-kit/src/index.ts)在共享转换真正调用延迟 reader 时取得执行租约，不随首个界面等待方提前释放；显式目标的渲染不触碰 Host 文件系统。[媒体及文件原生交接](packages/api/session-controller/src/file-system.ts)与[目录应用启动](packages/host/open-in-app/src/directory.ts)携带 Session／Workspace 身份、以实时或冷 header 选择文件系统；媒体重定向与缓存 URL 保留 Session，原生交接要求真实 Host 映射。[文件交付操作](packages/client/ui-deliverables/src/present-open.ts)也保留事件所属 Session，不以同名 Host 文件验证。只有明确不带作用域的 Host 下载文件保留原生打开语义。[本地文件建议](packages/context/file-reference-local/src/index.ts)在显式目标上拒绝本机目录索引；[建议菜单](packages/client/ui-input-trigger/src/core/menu.ts)保留失败分组并显示可继续手动输入的本地化提示，不伪装为空目录。[Session Controller](packages/api/session-controller/src/index.ts) 保留的原生路由继续使用 `@deepseek-ai/dsh-native-command`，其 peer 与 dev 依赖声明及 tsconfig 引用随包保留；上游随用法一起撤下了声明，缺失时该包在纯 Node 的 profile 启动中导入失败。合并上游时核对所有 scope 构造点、HTTP owner 准入、冷态与离线读取、共享 Office 等待方取消、真实 Host 映射、原生路由的依赖声明及原有本地打开行为。

功能与组件优先放入 `packages/hemi/` 的所属插件。非插件的 Electron 适配集中在 `packages/hemi/customizations/`，桌面壳通过包入口导入；皮肤继续由 `packages/client/ui-hemi-skins/` 插件提供，默认经典使用随浅深色切换的黑白配色，不显示人物背景，保留其他皮肤和有效的已保存选择；独立安装层保留在 `plugins/`。详见[目录规则](packages/hemi/README.md)。

GitHub 桌面分发由 `packages/hemi/customizations/release/` 拥有，参考原 Hemi 的公开 generic 清单与单一 publisher，保留 DSH 原生渠道、任务停止确认和安装。Releases 存放固定版本附件，独立分支按目标和渠道保存清单，因此单平台发布无需跨架构合并或中继。`apps/desktop/scripts/desktop-auto-update-environment.mjs` 在统一解析入口调用 Hemi 适配并拒绝误用 COS；`desktop-package-environment.mjs` 只增加文件管理的 Hemi 配置，过滤父进程重定向；`desktop-policy-environment.mjs` 及声明文件允许显式关闭独立策略服务。没有现成的分发 provider 注册入口，因此保留这些窄打包接入，客户端主进程与更新状态机不修改。`scripts/check-workspace-constraints.ts` 仅为该私有适配包登记预编译阶段使用的 `.mjs` 发布工具、声明文件与公开证书，不放宽其他包的文件规则。新的薄 CLI `hemi-github-release.ts` 和 `apps/desktop/package.json` 接入自有发布器，`.github/workflows/hemi-desktop-release.yml` 默认使用 GitHub 托管 runner 和社区签名，可选正式证书机器，独立于上游 COS 工作流。工作流与发布 CLI 默认同时选择 `mac-arm64`、`mac-x64`、`win-x64`，仍允许显式选择部分目标；仓库目标变量须与所需发布范围一致。验证涵盖默认矩阵、显式目标覆盖、缺少目标时拒绝发布、原生清单解析、完成记录与哈希、失败恢复及工作流顺序；常规发版以 GitHub Actions 发布成功为准，公网下载和已安装升级按需检查。合并上游时核对分发解析、dotenv 隔离、显式策略关闭、完整打包记录、非强制分支写入，以及上游是否已有可替代的配置入口。

Windows 社区版的打包入口与运行时自检分别保留在 `apps/desktop/scripts/package-target.ts` 和 `smoke-packaged-runtime.ts`，因为产物路径和组装后的验证由桌面构建器拥有。签名策略复用 Hemi 自有适配；社区版使用正常发布目录并执行完整运行时检查，仅不要求 Authenticode。显式 `--unsigned` 仍选择本地调试目录，正式版仍校验签名。合并上游时核对三种模式的路径、验签，以及自检失败时不得生成发布完成记录。

Hemi 桌面身份由 `customizations/release/identity.mjs` 和 `src/desktop-identity.ts` 拥有。`desktop-product.mjs` 将文件管理的 GitHub 分发映射到 Hemi 应用与可执行文件，保留 `hemi-dsh` 安装包前缀、分发标记及外部协议；builder、打包与冒烟路径共用选择结果；`installer-locales.mjs` 的通用产品名参数只替换生成文案，保留原始翻译和默认名称。主进程在读取偏好、日志和实例锁前应用显式包标记，采用独立 userData 和 `~/.hemi-dsh` 默认目录，保留明确指定的 DSH_HOME，不搬迁旧数据。`client-build-environment.ts` 和 `build.ts` 仅增加通用发行方标题输入，默认官方标题不变；Hemi 皮肤插件通过已有侧栏名称插槽覆盖字标。应用 ID、证书和 feed URL 保持一致，旧完成记录仍可恢复发布。合并上游时核对启动顺序、文件名推导、数据路径优先级、品牌插槽卸载和产物标题记录。

GitHub 社区签名由自有 `release/signing.mjs`、`setup.mjs`、`cua.mjs` 管理，复用原 Hemi 固定证书的公开部分，私钥仅由现有 P12 secrets 提供。macOS 使用固定叶证书要求、无时间戳、不公证；Windows 明确未签名。桌面 `electron-builder-config.mjs`、声明文件、`macos-signing-keychain.mjs`、`package-target.ts`、`prepare-dsh.ts` 和环境加载器仅按文件中显式模式接入，不改变 DSH 默认正式签名和 COS 流程。`macos-runtime.ts` 提供通用签名策略入口，复用现有遍历、JIT 权限、Python 别名校验和并发收敛，Hemi 自有策略签署固定证书、继承 JIT 权限并为无 Team ID 的运行时补充库校验例外，验证封存 helper；正式证书与缓存策略保留。原生 CUA `build_app.py` 增加可选时间戳及 requirements 参数，在写入内容摘要清单前签名，默认行为不变；社区 helper 不伪造官方 npm 公证清单。私有配置与临时钥匙串只清理自有路径，不修改证书信任，也不生成或轮换 Hemi 密钥。隔离证书的真实 Electron 验证已通过 Squirrel.Mac 接受变更应用。合并上游时核对自定义 signer 调用、证书固定要求、凭据生命周期、helper 清单、完成记录模式和签名验证开关。

AppleDouble 防污染由[共享运行时复制](packages/skill/tool-workspace-dependencies/src/index.ts)负责：复制前按文件名前缀与二进制魔数过滤源副文件，复制结束后清理目的端新生成的副文件，保留同前缀合法内容和 Python 相对别名，不跟随目的目录链接，不吞读取失败。[构建身份](scripts/primary-runtime/prepare.ts)递增组装代数，使旧污染缓存重新安装。这一流程发生在插件启动前，没有可用的插件扩展入口；Python 标准库、包版本完整性检查及运行时自检保持不变。构建器清理旧运行时与 Office 资源目录时使用 Node 原生有界重试处理瞬态 ENOTEMPTY，持续失败仍中止准备，不混用旧产物和新产物。开发版应用的[生成包装](apps/desktop/scripts/development-app.ts)在复制 Electron 后、签名前移除真实 AppleDouble 文件；ditto 的属性选项不能过滤已存在的普通副文件，原 Electron 包和签名身份保持不变。[开发启动](apps/desktop/scripts/dev.ts)及冷启动包装清除 GUI 继承的 ELECTRON_RUN_AS_NODE，Host 子进程仍由自己的启动器设置 Node 模式。验证包括 117 项定向回归及外置盘目标的 Python、Office 文档读写、pip check 和 pnpm 版本检查。合并上游时核对复制双端清理、合法文件保留、错误传播和缓存失效；上游提供等价实现后移除本补丁。

模型菜单的组件、样式、替代选型状态和注册现由 `routing-ui/src/client/model-picker/` 拥有。原生 `ui-model-selection` 恢复自己的组件和目录服务，保留 `/model`；通用 `showComposer` 配置默认开启，Hemi 组合显式关闭并由路由 UI 插件注册菜单。菜单共用原生目录，不复制目录控制器。定制菜单样式和排序随所属组件维护。推理强度在模型按钮右侧独立展示，沿用原生能力判断和选型保存，自动路由在同一位置展示按会话保存的四档选择器；此布局只修改 Hemi 自有组件。模型菜单和回合用量弹窗使用原生 CSS anchor 定位，保留 body portal、独立推理按钮与原有关闭行为，不依赖已移除的 JavaScript 定位 hook；合并时核对缩放、滚动、窄屏边距与多弹窗的锚点隔离。

推理能力缺失时，由 `hemi/model-access/src/protocol-reasoning.ts` 提供协议默认档位；`llm/llm-pi-ai` 提供通用的临时配置瀑布和型号默认档位解析，目录、设置校验和请求共用同一结果，无 Hemi 插件时保持上游行为。自动路由的四档、会话保存与型号映射归 `hemi/routing`，界面归 `hemi/routing-ui`；现有同步选型钩子无法等待型号能力，因此映射放在已有等待式 pre-step，保留原生子任务绑定和生命周期。合并上游须核对未知能力、显式禁用、默认值与实际字段发送，以及四档选择不退出自动路由。

Codex WebSocket 故障记录归 [Hemi 模型接入插件](packages/hemi/model-access/README.zh.md)。原有 LLM 分片不保留 SDK 传输诊断，成功降级后也不会出现错误分片；因此 `llm/llm-pi-ai/src/{adapter,stream,transport-diagnostics,types,index}.ts` 在终止事件转换前提取允许记录的元数据，发出进程内事件，由 Hemi 插件追加到本地日志。没有更改会话持久化、错误码、重试或降级。484 项定向测试通过，覆盖流开始后收到 `1012`、开始前断开后成功改用 SSE，以及原始关闭原因、提示词和令牌不写入日志。合并上游时核对 SDK 终止事件仍携带关闭码、阶段及降级信息；上游提供等价事件后移除本地接入。

新会话偏好继承归 `hemi/routing`，通过已有串行 `agent/created` 钩子，仅为真正新建的普通会话保存模式与自动路由强度快照。`newSessionMode`、`newSessionEffort` 与显式选择同事务保存，初始默认和旧会话回退保持原样；新会话采样等待偏好事务完成及回滚，取消创建不阻塞 Loader 卸载。恢复、分叉、子会话及复用草稿不重新初始化。固定型号与强度仍使用原生默认服务，Hemi 菜单重新选择当前值时也提交显式选择。未增加上游运行时代码修改；接口说明由生成器维护。合并时核对原生创建来源、初始化取消信号、设置事务与菜单选型回调，保持原生子任务生命周期。验证包括 171 项 Host/界面回归，以及 Chromium、WebKit 两项真实组合场景和新会话显示预期，覆盖自动与固定模式继承、强度保存及旧会话隔离；没有请求真实模型或更新用户安装的应用。限定代码的 lint、两个 Hemi 包类型检查、中英文配对与最新产物构建 8 项均通过，Client 聚合检查通过。Host 聚合检查受并行改动中默认模型可空类型的未更新消费者阻塞，接口目录再生成受同批桌面引导 Remote 的 JSDoc 缺失阻塞；未改动或绕过这些检查。

模型导入的完整 ID 匹配与默认能力展示归 `hemi/model-access/src/model-catalog.ts` 和 `hemi/model-access-ui`。现有 profile 瀑布无法独立表达“继承输出容量但不设置请求上限”，因此 `llm-pi-ai/src/catalog.ts`、`config.ts` 保留通用 `catalogProvider` 引用及校验，只继承名称、输入类型和容量；`index.ts` 导出目录读取及默认值，确保 Hemi 使用已发布入口而非源码路径。合并上游须核对引用失效报错、显式覆盖优先、原连接传输保持独立及未修改默认值的保存行为。实际验证包括 117 项定向测试、型号设置浏览器回放、构建包入口导入冒烟、`build:artifacts`、`build:check`、`doc-sync` 与定向 lint。

独立推理选择器的浏览器场景为 `apps/web/tests/hemi-effort-picker.e2e.ts`；`apps/web/tsconfig.json` 排除该 Host 场景，`tsconfig.host.json` 负责检查，产品运行时无需新增扩展点。实际验证包括 29 项菜单行为测试、Chromium/WebKit 浅深色与 390px/1280px 布局、保存和焦点恢复、`build:artifacts`、`build:check` 与 `doc-sync`；合并上游时须保留两组按钮和对应测试的能力判断。

VVCode 订阅授权、应用分组与模型 Key 隔离归 [模型接入插件](packages/hemi/model-access/README.zh.md)，账号卡片及分组模型管理弹窗归 [模型接入界面](packages/hemi/model-access-ui/README.zh.md)。各组使用独立原生提供方、Key 和勾选列表；目录使用登录态只读接口，拉取不创建或获取模型 Key，仅在保存启用未连接组时准备调用连接。弹窗将勾选暂存为草稿，一次原子保存多组选择，取消不准备连接或提交勾选。已有手动 `vvcode` 提供方不被空订阅路由占用，型号选项按实际绑定而非名称前缀判定归属。旧单组数据自动接纳到新集合，保留 `vvcode` 路由以兼容已保存会话，说明见[迁移指南](docs/upgrade-guide/v0.2.2-rc.1/hemi-vvcode-groups/guide.zh.md)。账号授权与分组连接复用已有授权、凭据、LLM 适配器及设置注册入口；通用模型能力解析的原生目录扩展见下段；[Web 编译配置](apps/web/tsconfig.json)排除其 Host 浏览器场景，[Host 编译配置](tsconfig.host.json)检查[真实组装用例](apps/web/tests/hemi-vvcode.e2e.ts)。合并上游时保留 PAT 与模型 Key 分离、专属组目录来源、跨站重定向拒绝、取消后的资源收敛，以及过期重新登录时的选择保留；服务端令牌不因本地断开而撤销。余额和有效订阅额度使用独立的只读查询，旧授权缺少钱包权限时保留余额并提示重新授权，不混入过期订阅或把读取失败当成零。[API 生成器](scripts/gen-cordis-catalog.ts)的既有类型链接表登记目录、用量和多组选择类型，指向 [Hemi 子系统说明](docs/subsystems/hemi.md)，无需运行时扩展。验证包含 328 项定向回归、真实 Loader 多组同名模型的独立 Key 请求、目录撤权时序、持久化失败与旧 Key 所有权恢复，以及弹窗保存、取消、搜索、折叠和余额状态的浏览器回放；完整产物、消费者构建和文档校验通过。

通用推理能力由 [Pi 目录解析器](packages/llm/llm-pi-ai/src/catalog.ts)统一生成，[主入口](packages/llm/llm-pi-ai/src/index.ts)导出共享协议编码分类；该解析器保留目录引用的编码限制和矛盾配置诊断。Hemi 的[模型目录](packages/hemi/model-access/src/model-catalog.ts)按完整模型 ID 匹配能力，不按连接品牌或协议推断模型身份，冲突记录不任取首项，一致的非推理声明不因容量冲突丢失。[协议策略](packages/hemi/model-access/src/protocol-reasoning.ts)在自有装饰器中物化已识别模型的档位，同协议只复用无需额外模板参数的思考格式，跨协议使用目标编码，不引入原厂接口、鉴权或请求头。只有没有可用模型档位时才应用 OpenAI／Anthropic 兜底，显式档位和禁用优先；普通 API 与 VVCode 共用结果，无型号名称特判，无新增上游运行时修改。迁移说明见[推理引用指南](docs/upgrade-guide/v0.2.2-rc.1/model-reasoning-reference/guide.zh.md)。[浏览器回归](apps/web/tests/hemi-model-reasoning.e2e.ts)通过实际组合核对菜单、保存、真实参数编码和持久会话回放；[Web 编译配置](apps/web/tsconfig.json)排除此 Host 场景，由 [Host 编译配置](tsconfig.host.json)检查。合并上游时核对身份歧义、明确非推理、缺失档位回退、模型开关参数及跨协议编码的一致性。

记忆、备份与模型接入页的控件组合归各自的 `packages/hemi/*-ui` 插件，使用现有 `Button`、`Input`、`Switch`、`SegmentedControl`，不修改公共设置外壳、配置表单、Remote 或保存策略。现有模型接入浏览器用例按标准 tab 语义选择接入方式，无需新的运行时扩展。验证包括 34 项组件回归、三个 UI 包类型检查、Client 聚合检查、限定 lint 和 12 组源码组件的明暗／390px 与桌面渲染；真实 Host 的记忆保存、冲突与重新加载场景通过。全仓 Host 检查及 GUI 聚合未全部通过，三页的完整组合复验受系统原生依赖加载阻塞，未作为成功证据。合并时保留公共控件依赖、字段标签、键盘切换、草稿保留和窄屏布局；源码构建不替换运行中的安装版。

备份错误分类归 [backup](packages/hemi/backup/README.zh.md)，本地化摘要和恢复安全提示归 [backup-ui](packages/hemi/backup-ui/README.zh.md)，不改变备份执行、定时或恢复策略。[真实组合回归](apps/web/tests/hemi-backup-errors.e2e.ts)使用 Host 服务，因此由 [Host 编译配置](tsconfig.host.json)纳入、[Web 编译配置](apps/web/tsconfig.json)排除，现有 Client 程序不能同时加载 Host 的 Context 声明。验证包含定向行为测试、中英文错误回放、1280px 浅色与 390px 深色页面、完整产物及消费者类型检查；旧记录只显示通用提示，新记录按错误码报告流量不足，部分恢复仍保留风险警告与安全副本位置。合并上游时保留该测试的编译归属，核对原始响应不进入界面、普通 403 不误报密码错误，以及语言更新不清空草稿或提前解锁操作；用户安装版不由源码构建替换。

操作错误的共享安全摘要归 [UI 原语](packages/client/ui-primitives/README.zh.md#operation-error-summaries)，通用文案归 [common 字典](packages/client/locale/README.zh.md)。现有纯 UI 公共包提供 `userErrorMessage`，不新增服务或全局传输改写；业务码、部分完成警告和字段校验仍由各功能拥有。`UserFacingError` 仅承载界面主动生成的本地化建议，原始失败保留在 cause；未知写结果提示先核对状态，不声称已回滚。上游保留修改仅在模型、工作区、命令、输入区、权限、计划、文件与预览等已有呈现/注入入口接入共享函数，并让解包继续抛出原结构化错误；Hemi 自有页面沿用同一机制。模型与工具转录、开发者诊断、未启用的终端恢复/清理组件不改变。验证包括共享字典跨命名空间切换、原始 XML/路径/token 不进入提示、明确业务建议及草稿保留、原始失败身份保留的定向回归；完整产物和 Host/Client 聚合检查通过。合并上游时核对公共模块身份、common 回退、业务警告优先及运行时生命周期不变，避免将未知错误重新拼成诊断文本或把 locale 更新加入初始化依赖。

模型测试的独立并发归 [model-settings](packages/hemi/model-settings/README.zh.md)，行级旋转图标与失败队列归 [model-access-ui](packages/hemi/model-access-ui/README.zh.md)，通过现有 `shell.overlay` 持有公共 Toast，关闭设置不清除通知。上游 [Toast 样式](packages/client/ui-primitives/src/Toast.module.css) 只增加长标识符换行；门户不属于功能组件的 DOM，局部样式无法覆盖其文字，因此通用换行保留在原语中，并同步其说明与断言。[既有浏览器场景](apps/web/tests/hemi-model-settings.e2e.ts)覆盖并发请求、失败提示与窄屏展示。已通过 63 项组件／反馈回归和 8 项 Host 回归，并通过真实浏览器的双请求重叠、逆序完成、390px 明暗主题、错误提示和关闭设置后通知保留验收。完整构建的 10 项检查通过；`doc-sync` 的 41 项通过，两项陈旧目录重新生成后单独复查通过。合并上游时核对图标替换、通知按序显示与卸载、长 ID 换行，以及独立流的授权、取消与超时隔离。

New API 的 API tab 入口、引导弹窗、关闭后草稿和进度保留、导入完成后的列表刷新归 `hemi/model-access-ui`。设置页只保留订阅与 API 两类，桌面弹窗默认使用 HTTPS，站点登录视图内嵌于弹窗；用户完成登录后，在同一处核验账号并进入模型选择。没有桌面桥接时保留已有令牌导入。登录视图的 IPC 和隔离配置归 `hemi/customizations`，设置框架及原生创建与撤销事务保持原有职责。已有 `apps/web/tests/hemi-model-access.e2e.ts` 和 `hemi-model-settings.e2e.ts` 更新入口定位并覆盖真实 Host 组合，外部站点和原生 IPC 端点使用测试替身；390px／1280px 明暗截图、键盘返回和草稿继续已验证。合并时保留成功后列表重读、再次接入、关闭不等于取消，以及未完成撤销的明确提示；源码构建不替换安装版应用。

选择模型弹窗的文案、搜索布局、列表滚动与选中反馈归 `hemi/model-access-ui`，使用独立 CSS Module，不修改通用 Modal 或全局主题。`apps/web/tests/hemi-model-access.e2e.ts` 在既有真实组合场景中覆盖列表、确认添加与读取失败，并记录选择弹窗的 ARIA 预期；浅深色的 390px、1280px 和矮窗口截图及主按钮文字对比度断言通过。合并上游时核对原生 Modal 的高度约束、搜索无障碍名称、筛选后的选择保留及刷新语义；源码构建不替换运行中的安装版。

独立安装层使用插槽优先级覆盖旧官方模型菜单，并复用其已声明的标签和选项子插槽；支持 `showComposer` 的 Hemi 组合则关闭原生菜单。四个角色 preset 的来源为 `packages/hemi/routing/roles.patch.yml`；`plugins/hemi-model-routing/sync-config.mjs` 生成内置角色配置和独立安装配置，打包与路由组合测试拒绝配置漂移。独立层覆写匹配版本的 standard preset，保留原生异步行为。

Hemi 在角色配置中为侦察、分析、执行、设计声明 `subagentOnly`。原生 roster 没有区分主会话和委派用途的扩展点，因此 `preset/agent-preset` 与 `preset/agent-preset-registry` 接受并传递通用标记，`client/ui-agent-preset` 在模式菜单和默认设置读取该标记。`api/session-controller`、`experimental/webhook` 与注册表的空白会话切换在接受新主会话选型时校验实际加载的版本。旧角色默认值回到部署默认值，已有会话恢复、分叉与委派仍按 ID 加载。合并上游时核对标记的缺省行为、旧默认值、历史标签和子会话的原生绑定；有等价扩展后移除 fork 接入。486 项定向测试和 4 项构建后 Web 场景通过，涵盖两个入口、旧默认值、四角色原生委派、模型绑定和录制会话回放。

| 上游文件或模块 | 保留修改的背景 | 合并上游时核对 |
| --- | --- | --- |
| `client/ui-model-selection` | 通用 `showComposer` 开关、模型标签与工具选项类型；无需导入 Hemi 组件或保存 Hemi 模式 | 默认原生菜单、关闭后 `/model` 与目录仍可用、Hemi 菜单接管与卸载 |
| `client/ui-chat` | 回合用量增加可替换插槽；原生面板保留为 fallback | 插槽声明与渲染一致，无插件时使用原生面板 |
| `client/ui-settings-models`、`ui-settings-general` | 复用原生供应商编辑器并替换导航，避免重复入口 | 编辑器工厂、默认入口开关、导航与页面选择相同优先级 |
| `core/agent`、`api/session-controller` | 用户手动选型前等待路由插件保存固定模式；未选型号的空白会话先让路由补选，仍为空则拒绝提交 | 同型号选择也发出事件；保存失败不得先切换模型；保留上游持久请求去重与空内容继续入口，缺少型号时不存附件、不入队 |
| `subagent/subagent` | 原生角色绑定模型和推理强度的通用钩子 | 绑定后能力校验；原生工具、独立生命周期和完成通知保持上游行为 |
| `scripts/gen-cordis-catalog`、`gen-doc-graphs`、`doc-standard.spec` | 登记 Hemi 服务、DTO 文档归属和 Electron 适配库分类，接口目录由生成器维护 | 新增或移除插件时更新归属映射，运行目录生成和文档检查 |
| `scripts/session-snapshot-corpus.corpus` | 发现快照测试时跳过桌面开发应用产物，避免扫描其依赖副本 | 仅跳过 `.desktop-build` 产物，不排除源测试 |
| `core/session` | 非 surface 的辅助摘要事件允许携带可忽略标记 | 写入保留标记，缺少插件的读取方可跳过辅助记录 |
| `llm/llm-pi-ai` | 插件复用认证工具；移除型号时保留授权和连接 | 导出、空目录和型号过滤行为 |
| `llm/token-meter` | 更换模型后清除旧上下文压力样本，避免错误占用率 | 投影版本与恢复、路由变化后重新采样 |
| `apps/desktop` 的 `main`、`preload-app`、`ipc` | Electron 资源不属于 Host 插件；只导入二开适配，壳保留授权与关闭次序 | 沙箱 preload 不含主进程代码、IPC 发送方检查、关闭时先保存导入状态 |
| `apps/desktop-host`、桌面 `host-process` 与 boot handler | HMR 后从当前 Host 取得实时启动清单，避免旧资源地址失效 | IPC 请求关联、Host 更换检查、连续构建重载 |
| 桌面 `scripts/dev`、`development-app`、`main` | 开发壳加载本次构建并固定 runtime；隔离同步目录元数据，拒绝复用失效签名；开发模式 Renderer DevTools 默认关闭，`DSH_DESKTOP_OPEN_DEVTOOLS=1` 才显式打开（`dev.ts` 默认 `'0'`，`main.ts` 判断 `=== '1'`；上游默认自动打开、`=0` 关闭） | 开发入口刷新与打包入口不混用；DevTools 默认不随开发壳弹出 |
| `scripts/check-workspace-constraints` | Hemi 包使用 fork 源码地址；Electron 适配保持私有，单独声明构建入口的发布文件 | 不改变其他 DSH 包的仓库和发布规则 |
| bundle、preset、依赖清单、tsconfig | 装配插件、角色和构建依赖；客户端源码别名确保真实组合测试不依赖已构建包 | 插件行可解析，独立安装层与内置组合不重复注册 |
| `client/ui-primitives`（Toast.module.css）、`client/ui-attachment`（DropOverlay.module.css） | 两个纯视觉覆盖层（顶部公告条、全屏拖入遮罩）门户到 body 后被壳的 darwin `body > :not(#root)` no-drag 规则收集，在展示期间抹掉标题栏拖拽与原生双击最大化；各加 `-webkit-app-region: initial !important` 退出收集（同 ui-hemi-skins Backdrop 先例），pointer-events 与按钮可点性不变 | 上游 rc.4 重构为 universal initial 复位加 `data-window-drag` 显式声明，但 `body > :not(#root)` 的 no-drag 收集仍在，两处退出声明保留；收集规则再变时同步退出声明与对应 CSS 断言测试；确认 toast 动作按钮与拖入事件仍可达 |
| `client/ui-conversation`（ConversationRoot.module.css） | 会话操作区容器的 macOS `no-drag` 同时排除了「标准模式」等静态标签和空白。布局容器归会话顶栏，现有插槽只能更换区内内容，因此在原样式中移除容器的排除规则，复用壳的控件排除规则，并禁用会话顶栏的文字选中 | 检查操作区空白及静态标签的原生双击，保留按钮点击。`window-drag-coverage.e2e.ts` 的 14 项浏览器回归通过，包含双击不选中文字、拖拽范围及控件命中 |

`core/session/src/known-event-types.ts`、持久化与配置目录、客户端插槽目录由生成器维护；出现 Hemi 名称是源声明的生成结果，不手写删改。相关测试与预期输出跟随所属行为维护。未涉及本次收拢的其他工作区改动保持原状。

## 2026-12-15 · 工作区按钮的默认工作区重置

- 新会话 hero 的 Workspace chip：默认工作区（存储标题为 `default-workspace` 的工作区，界面显示为「默认工作区」）存在且当前选中的不是它时，hover 该 chip 会把 chevron 原位换成一个小 ×（[HeroShell.module.css](packages/client/ui-conversation/src/client/skeleton/HeroShell.module.css) 的 `.workspaceReset` 覆盖按钮，与 `.workspace` 同组按钮样式；无 hover 设备始终显示 ×），点击沿用选择工作区的 `onWorkspaceSelected(workspaceId, moveDraft)` 流程切回默认工作区，选中后 × 不再出现。[ConversationContent](packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx) 负责默认工作区判定与选择，[EmptyHero.tsx](packages/client/ui-conversation/src/client/skeleton/EmptyHero.tsx) 的 `WorkspaceChip` 持有该覆盖按钮与其 tooltip；文案是 ui-conversation 的 `hero.switchToDefaultWorkspace`。
- 客户端 Workspace 快照没有 `defaultWorkspaceId`，这里沿用 ui-schedule 已在用的 `title === DEFAULT_WORKSPACE_DIRECTORY` 约定；合并上游时如果快照开始提供默认工作区身份，改用该字段。8 种 locale 同步新增文案。
- 验证：ui-conversation 全量单测通过（新增两条：显示条件与点击切换、已默认或无默认时不显示）；`apps/web/tests/default-workspace.e2e.ts` 新增真实浏览器用例。

## 2026-12-15 · 选择器工作区行的右键菜单

- 新会话页「选择工作区」下拉（`conversation.hero.workspace` 的 `WorkspacePickFlow` 与 `workspace.picker` Factory）中列出的工作区行复用侧栏工作区行的 `workspace` 右键目标：右键、菜单键或 Shift+F10 打开同一份菜单，不选择该行。选择一项后选择器收起并把焦点还给触发按钮；Escape 只关闭菜单，选择器保留（与同一下拉中的 SSH 连接行一致）。
- 位置：[ui-primitives Menu](packages/client/ui-primitives/src/client/Menu.tsx) 为 `MenuItem` 增加可选 `contextMenuProps` 并转发给该行按钮；[ui-context-menu](packages/client/ui-context-menu/src/client/index.ts) 增加 `ContextMenus.selection`（`seq`/`target`/`opener`），`MenuResolution.select` 返回是否执行了已启用的操作；[ui-workspace](packages/client/ui-workspace/src/client/WorkspacePicker.tsx) 的 `WorkspacePickFlow` 为列出的工作区行绑定 `getTriggerProps`，两个注入面增加 `contextMenuSelection` 并在本选择器行触发的动作完成后收起。选择器的行是 `Menu` 数据条目，菜单没有把右键手势附加到数据行按钮的入口；共享菜单也没有「由该行触发的动作已执行」的通知，因此两个扩展都加在各自拥有者：通用的数据行手势字段与共享菜单的完成通知，工作区内容仍只在 ui-workspace。
- 行为差异：`MenuResolution.select` 的返回值由 `void` 变为布尔值（未启用、子菜单父行、未知或已释放的 id 返回 false）；解析与执行流程不变。此前选择器里的工作区行没有任何右键绑定，Electron 下没有默认菜单。
- 验证：单测覆盖数据行手势转发、`selection` 发布与 `select` 返回值、选择器行的目标/键盘手势/收起与焦点；`apps/web/tests/context-menus.e2e.ts` 新增三平台真实浏览器用例（菜单四项、Escape 后行仍聚焦、选「重命名」后选择器关闭并开对话框）；`ui-context-menu` 源码覆盖率 100%，客户端聚合 typecheck 通过。既有失败另行记录（与本次无关）：会话菜单快照多一条「Mark as unread」、`updates an open Session menu…` 超时、`offers completed Desktop destinations…` 的 toast 定位，以及 `hemi-ssh-servers.e2e.ts` 的 remote-workspace-actions golden 分隔线；stash 后同一基线复现。
- 合并上游时核对：`Menu` 是否已有数据行手势入口、`contextMenus` 是否已有选中完成通知、`WorkspacePickFlow` 与 `MenuItem` 的结构是否变化；若上游提供等价扩展，撤下本改动并沿用上游。

## 2026-12-10 · 合并上游 DSH 0.2.3-alpha.4

- 合并上游 DSH 0.2.3-alpha.3…0.2.3-alpha.4（tag `dsh-v0.2.3-alpha.4`，737 提交，4005 个文件，+141102/−30538）。137 处冲突全部解决：39 份文档（19 对英中与根 `AGENTS.md`）、36 个生成物与清单配置、62 个源码与测试。生成物、配对记录与锁文件先取上游，再由 18 个生成器、`verify-translation-pairing --write --all`（1604 对）与重新安装恢复 Hemi 条目；12 个 Hemi 包版本对齐 0.2.3-alpha.4。
- 上游把 Session 存储层拆成三个包：[session-store](packages/core/session-store/src/index.ts)（`SessionStore` 实现）、[session-data](packages/core/session-data/src/index.ts)（`SessionDataService`、`buildForkCreation`）与 `session-data-persisted`；`Session`、`SessionId` 变为纯类型，`SessionStore.fork()`、`ctx.sessions.create()`、`Session.create()` 与 `prepare(id, …)` 退役。Hemi 的执行域接入随之迁移：租约注册表 `ExecutionProviders` 在 store 实现里实例化，并在[依赖策略](scripts/package-dependency-policy.ts)登记为 peer 值导入；`buildForkCreation` 继承 `executionTarget`，header 校验准入该身份。
- 模型目录从 Session Remote 迁到 [models](packages/api/settings-controller/src/models.ts) Remote（`ctx.modelController`，错误码前缀 `models/`）：`session.modelCatalog`、`session.initializeDefaultModel` 与 `session/provider-models-unavailable`、`session/provider-credentials-unavailable` 退役，`ModelCatalog.default` 可为 null，账号界面显式传入 `'deepseek-account'`。Typert 不允许 Remote 参数带默认值，`initializeDefaultModel(provider?)` 因此把默认 provider 放进方法体。
- 会话级原生文件操作保留在 [session-controller](packages/api/session-controller/src/index.ts)（`session.canOpenWorkspacePath`、`openWorkspacePath`、`workspacePathApplications` 均带 `sessionId`），上游无会话版本落在 [desktopFiles](packages/api/workspace-files/src/index.ts) Remote；liveshare 的端点分类表与 viewer 角色清单同时登记两侧端点。`fileReferences` Remote 命名空间迁到 [file-reference](packages/context/file-reference/src/index.ts) seam（`remoteList`），Hemi 的 `file-reference/unsupported-environment` 随之归该包声明，session-controller 的 `file-references.ts` 退役。
- `resumeWith` 保持「先取执行环境、再读写日志」的顺序，但改用 `sessionPersistence.stat` 只读 header（受 `raceAbortCall` 保护）：既恢复上游的中止语义（未完成的 open 及时拒绝、迟到句柄被释放），又避免为取 header 整卷读取并校验日志。`DSH_NODE_EXECUTABLE` 与目录类变量同属部署本地事实，[shell-env](packages/shell/shell-env/src/index.ts) 对显式执行目标的会话不再输出它（此前遗漏），README 对同步更新。
- 上游新增的门禁：`verify-no-nested-ternary` 的基线不含 Hemi 文件，152 处合并前既有的嵌套条件表达式按其自身扫描器与指纹逐条并入基线（对 `HEAD` 文本核验，差额 0），7 条在 Hemi 树上已无对应对象的过期条目按门禁建议清理，收敛为 1836；`scripts/ci-workflow.spec.ts` 要求每个工作流顶层传递实验性编译器开关，Hemi 的[发版工作流](.github/workflows/hemi-desktop-release.yml)补齐；`react-perf/jsx-no-new-function-as-prop` 规则（上游以 `useCallback` 包裹渲染期处理器的方式达标）在 Hemi 的六个 `*-ui` 包与几处上游自有文件里共 147 处内联处理器按同一方式改写，另清理 6 处多余类型断言、1 处多余可选链与 2 处 `MutableRefObject` 弃用。
- 上游把 pi-ai 从 1.3.0 升到 1.8.0，目录数据随之扩大（codex 收录到 gpt-6.2，baseten 的 Kimi 条目消失）：Hemi 的协议推理契约不变，用例改用目录仍不认识的 id，复合模板改用 baseten 的 Nemotron 条目，非推理模型只断言 effort 决策；上游让支持 `off` 的模型把 `off` 报告为默认档位（无 effort 请求本就按 `off` 发送），断言随之更新。
- 桌面：上游在 web bundle 之后、第三方之前插入 `@deepseek-ai/dsh-desktop-host`，Hemi 预装用例的 profile 列表随之更新；设置文档的首次带版本写入把旧 `nightly` 重置为 `stable`，keep-awake 用例期望同步，分节保存与未知字段保留不变。Electron-only 的 [customizations](packages/hemi/customizations/src/desktop-new-api.ts) 包按上游既有惯例登记为[导入门禁](packages/experimental/webworker-runtime/tests/compile/transform-corpus-check.ts)的基线豁免。
- 上游新包 `client-ui-environment` 的目录浏览失败沿用 Hemi 的规则：对话框显示共享安全摘要而非 Host 响应文本与路径，测试替身翻译器与生产一致地回退到公共词汇表。
- 持久化历史：新增 [2026-12-10-hemi-summary-request-alpha4-sources](docs/persistence-changes/2026-12-10-hemi-summary-request-alpha4-sources.md)（同版本决策），记录遗留事件 `hemi-memory/summary-request` 随上游 Message 来源再次变化（developer 角色的 `session-auto-resume` 来源与一个 user 角色变体替换）；[2026-11-09-session-execution-target](docs/persistence-changes/2026-11-09-session-execution-target.md) 的验证一节改指迁移后的存储层测试路径并补充本次检查。会话格式版本不变。
- 既有问题（合并前已存在，本次未改；以合并前提交运行同一批文件的结果为基线区分）：`files` 白名单（12 个 Hemi 包）、`verify-css-selectors` 的 `:has()`、`no-unknown-casts` 的过期基线条目、11 处空 catch、16 处入口导出；liveshare 的 3 个渲染用例与 `viewer-target-admission`、`relay-target-admission.host`；`environment-ssh` 与其 config 包的 Loader 组合（本机 Node 24.14.1 低于要求的 `^24.22.3`）；`webworker-packer` 的 profile-image、`product-analytics`、SDK 的 `execution-target-runtime`、`client-bundle-purity` 与 `client-bundle-chunk-deps`（macOS 临时目录 `/private` 前缀，换用无符号链接的 `TMPDIR` 后通过）、`locale-dictionary-parity`（Hemi 界面缺扩展语言）、`ui-theme` 三份样式、`section-icon`、`conversation-ui`、`purge-command`、`remote-access`、`api-catalog`、`hemi-routing` 的 loader-composition、`llm-deepseek-account` 的 5 条、`files-upload-cancel` 的 2 条、`check-workspace-constraints` 的 artwork 用例。
- 验证：`typecheck` 5 项、从零 `build` 11 项、`doc-sync` 43 项、`lint` 0 错误通过；全部生成器重跑后收敛（`gen-cordis-catalog` 需先补回三个会话级原生路由类型链接），翻译配对 1604 对一致，持久化格式 v0…v4 与类型历史一致。嵌套条件基线 1832：152 处存量并入后，另有 4 处在改写 `useCallback` 时写成链式三元，按门禁建议改为语句并清理其基线条目。`workspace-files` 的 `resolveRgPath` 值导入登记为安全的 peer 导出。全量单元测试 3421 个文件 70970 项，43 项失败全部属上一条的既有项或本机环境（`deepseek-chat-import` 的 `composition.host.spec.ts` 在全量并发下偶发、单独运行通过）。本机未运行真实浏览器回放与真实模型；真实 OpenSSH 用例因宿主机拒绝 `setaudit_addr` 无法在本环境验证。
- 发版补丁：[Computer Use 助手](packages/experimental/cua-macos/native/Sources/CuaNative/WindowShow.swift) 源码保持上游原样。上游在自建签名机上用更新的 Xcode 编译，而 GitHub 托管的 `macos-15` 与 `macos-15-intel` 镜像默认 Xcode 16.4，它拒绝上游助手的隔离参数闭包（`withCleanup` 的泛型结果与 `sending 'self'` 诊断）。[发版工作流](.github/workflows/hemi-desktop-release.yml) 只在编译该助手的一步通过 `DEVELOPER_DIR` 选用镜像自带的 Xcode 26.3，安装包构建与签名仍用默认工具链。合并上游时核对两张镜像仍预装该版本；镜像移除后该步会直接失败，需要改选新版本。


## 2026-12-01 · 合并上游 DSH 0.2.3-alpha.3

- 合并上游 DSH 0.2.3-alpha.2…0.2.3-alpha.3（tag dsh-v0.2.3-alpha.3，1150 提交，6033 个文件）。145 处冲突全部解决：14 个生成物（persistence-catalog 与 schema、module-graph、event-producer-consumer、config-catalog、THIRD_PARTY_NOTICES、api/slot-catalog、锁文件）和 24 份翻译配对记录先取上游，再由生成器、`verify-translation-pairing --write --all` 与 `pnpm install` 恢复 Hemi 条目；12 个配置与清单取并集（两份 tsconfig 聚合、`apps/web/tsconfig.json`、`ui-model-selection` 的 tsconfig 与依赖、`apps/desktop` 依赖、`cordis.patch.yml`、`check-workspace-constraints`、`gen-cordis-catalog`、`verify-package-readme-model-experience`）；其余 95 个源码、测试与文档对按"上游新行为加 Hemi 窄接入"解决。`cordis.patch.yml` 采用上游启用 base 已插入 `agent-preset-registry` 的新写法，Hemi 紧随其后的 desktop 级覆盖（`agent-default-model` 为 null，`session-log-deepseek`、`session-telemetry-otel`、`command-feedback` 停用）保留在原位。根 `AGENTS.md` 上限 2120→2135：上游正文 2118 词已贴近自身上限，Hemi 的 fork 规则行使其达到 2129。
- 迁到上游新位置：[llm-pi-ai](packages/llm/llm-pi-ai/src/index.ts) 的 `provider-profiles` 瀑布改为装饰 `own()` 的自身配置字典（上游把 `profiles()` 拆为 `own()` 与含 provider 行注册表的 `routes()`）；[agent-preset-registry](packages/preset/agent-preset-registry/src/index.ts) 的 `defaultId` 随上游可为 undefined，子会话专用默认值的回退保留，`resolve`、`retain` 经上游 `requested()` 解析；[hemi routing](packages/hemi/routing/src/index.ts) 的角色提示段改用上游 `AssembleContext.toolStep`（`ToolStep.declares`）判断 `subagent` 可用性，`toolSet` 已被上游移除；[桌面设置](apps/desktop/src/settings-file.ts) 的 keep-awake loose 节迁入上游 v1 迁移与分节字段（保存统一盖版本号，`hasInvalidField` 只检查 updates 字段，不阻塞迁移），[update-settings](apps/desktop/src/update-settings.ts) 采用上游的 `channelUnlocked`、`configVersion` 逻辑，`packagedChannel` 随上游 dsh-v0.2.3-alpha.3 的桌面设置 v1 迁移退役；[session-controller](packages/api/session-controller/src/index.ts) 的 `initializeDefaultModel(provider)` 保留显式 provider 参数并接入上游的已保存默认值保留逻辑；[V4 编解码](packages/session/session-format-v3-to-v4/src/codec.ts) 用一个 `splitV4OnlyFields` 同时拆出上游的 `side` 来源与 Hemi 的 `executionTarget`；[workspace-files](packages/api/workspace-files/src/index.ts) 采用上游的 `workspaceDescent` 回退，但只在操作选定的文件系统上判断。
- 上游把 `ui-primitives`、`ui-slots`、`ui-dockkit` 的值导入统一迁到 `/client` 子路径（包根只剩空 `apply` 的 Host 入口），Hemi 的 [user-error.ts](packages/client/ui-primitives/src/client/user-error.ts) 随包结构迁入 `src/client/`，90 个文件（`packages/hemi/*`、Hemi 修改过的上游文件与测试）的包根导入改为 `/client`；上游自有的浏览器夹具 `apps/web/tests/fixtures/plugins/*/client.js` 保持包名 `require`。上游同时升级到 React 19.3.1，六个 Hemi 界面包（backup-ui、model-access-ui、model-settings-ui、routing-ui、ssh-servers-ui、ui-hemi-skins）的 `react`、`react-dom` 对齐为 `^19.3.1`，否则 pnpm 为其链接 React 18 形成双实例，全部组件测试失效。
- 持久化历史：合并使 Hemi 的 [2026-11-09-session-execution-target](docs/persistence-changes/2026-11-09-session-execution-target.md) 与上游 `2026-11-20-side-session-origin` 在 `JsonlHeaderLine`、`SessionHeader` 上形成竞争终态记录，按指南把未接受的 Hemi 记录更新为上游记录的后继（同版本决策：已发布的 alpha.3 读取器把带 `executionTarget` 的 header 判为格式错误）。遗留事件 `hemi-memory/summary-request` 随上游 `Message` 来源（`im` 与 `todo-reminder` 的各 form、`plugin-reference` 的 recall form 及一个 user 角色变体替换）再次变化，单独登记 [2026-12-01-hemi-summary-request-alpha3-sources](docs/persistence-changes/2026-12-01-hemi-summary-request-alpha3-sources.md)。
- 随上游行为更新的测试：Hemi 界面测试的全局标准 props 补 `responsiveHooks()`、`themeHooks()`（上游新增 `useTheme`、`useMediaQuery`、`useMobile`、`useDocumentPortal`、`useDocumentViewport`）；keep-awake 用例的保存结果含 `version`；`agent-preset-registry` 的 `ctx.tools.schemas` 改为 `getAll`；`tool-subagent` 模型选择用例的 `agentOptions` 参数按持久化配置类型声明（Hemi 运行时 `AgentOptions` 允许显式 undefined 路由字段）；上游新的 office-frame-forwarding 用例补显式 `executionTarget: undefined` 与 `officeFace` 第三个安全呈现参数；`ui-workspace` 远端工作区行用例改用上游 `contextMenu.button` 的 `size`、`opener` 属性；`ui-settings-account` 的四份菜单快照和 `ui-primitives` 的 Toast 样式断言对齐上游（齿轮按钮退役后遗留的旧内容、`Toast.module.css` 新路径）；`plugins/hemi-model-routing/standard.patch.yml` 重新同步（`tool-office` 改为 `tool-document`）。退役过期的 Hemi 测试改写：`client/web` 的 `base-styles` 用例与 `base.css` 恢复上游版本（Hemi 期望的 `body[data-window-drag-recall] > #root` 规则自退役 base.css 拖拽复位后已不存在）。
- 本次未退役其他 Hemi 接入：上游 dsh-v0.2.3-alpha.3 的失败折叠仍输出原始 message，Hemi 的 `describeUnexpectedFailure` 与共享安全摘要保留；上游 `accountSignIn` provide 只覆盖打开对话框，Hemi 的 `account.connection` 工厂保留。合并上游时核对：`own()` 与注册 provider 行的装饰边界；`defaultId` 为空时各调用方的 `agent-preset/no-default` 路径；`toolStep.agent === scope` 的作用域匹配；keep-awake 与 updates 分节校验互不阻塞；`initializeDefaultModel` 在无已保存选择时继续选择；React 版本随上游再变时六个 Hemi 界面包同步。
- 既有问题（合并前已存在，本次未改）：`hemi-routing-settings` 非法角色配置写入表现为 `TypeError`（`loader-composition.spec.ts` 一项）；`llm-deepseek-account` 的 5 条 Hemi 用例未加载 `DeepSeekAuth`；`ui-settings-account` 的 `apply`、`ui-settings-general` 的 `section-icon`、`ui-subagent` 的 `conversation-ui`、`ui-theme` 三份样式规则、`session-controller` 的 `remote-access`、`api-catalog`、工作区约束的 Hemi artwork 用例、桌面 `purge-command`；`ui-conversation` README 中 `--dsh-composer-primary-foreground` 的说明已无对应变量。与 Hemi 改动无关的环境或上游用例：上游自有的 `llm-deepseek` `files-upload-cancel` 两项在本机 Node 24.14.1（低于要求的 `^24.22.3`）下稳定失败，Hemi 在该包只改 `listing-cache`；上游自有的 `api/gateway` `operator-connect` 一项在全量批处理中通过、单独运行稳定失败，其加载的包 Hemi 零改动；`hemi/ssh-servers` 的两个 OpenSSH 认证进程清理用例在全量并发下偶发，单独运行均通过。
- 发版前补齐（2026-12-02）：12 个 Hemi 包版本对齐 0.2.3-alpha.3；[routing-ui](packages/hemi/routing-ui/package.json) 补 `dsh-util-text-search` 的 devDependencies 声明；[rescope 校验](scripts/rescope-vendor.ts) 的 README 锚点随上游从 V17 改为 B7，新增两份上游升级指南与 `input-plugin-extensions` 夹具的 `cordis`、`schemastery` 豁免，并删除上游已收编的 6 条重复豁免；[工作区约束](scripts/check-workspace-constraints.ts) 的 `dsh-ssh` 白名单补回 `lib/stream-security-*.js`。`hygiene` 其余失败项在合并前即存在、本次未改：12 个 Hemi 包的 `files` 缺 `lib/types/**/*.d.ts.map`、`lib/**/*.js.map`、`src`（桌面打包不读取 `files`），`verify-plugin-entry-exports` 18 项（Hemi 入口导出常量与辅助函数），`verify-empty-catch` 11 项（model-access 遗留代码），`verify-css-selectors` 2 项（`:has()`），`no-unknown-casts` 基线一条过期条目。
- 验证：`typecheck` 5 项、从零 `build` 11 项、`doc-sync` 43 项通过；全部生成器重跑后收敛，`pnpm run clean` 清理上游删除包（`tool-executor-*`）遗留的构建产物后 `gen-tool-catalog` 恢复；翻译配对 1538 对一致，持久化历史 70 个根与 41 条记录一致。Client、Host 与 Hemi 包（`packages/client`、`packages/host`、`packages/hemi`）938 个文件 16389 项通过，11 项失败均属上一条；core、session、llm、preset、sandbox、ssh、subagent、api、extensions、桌面测试与约束脚本 782 个文件 14824 项通过，12 项失败均属上一条。Session、V4 编解码、JSONL 与 agent-loop 定向 32 个文件 1005 项通过。未运行真实浏览器回放、真实 sshd 与真实模型，未替换已安装的应用。

## 2026-11-26 · 合并上游 DSH 0.2.3-alpha.2

- 合并上游 DSH 0.2.2-rc.5…0.2.3-alpha.2（tag dsh-v0.2.3-alpha.2，946 提交）。469 处冲突全部解决：396 个 `package.json` 取上游版本并保留 Hemi 追加的依赖、脚本与发布文件项，12 个 Hemi 包版本对齐 0.2.3-alpha.2；生成目录、翻译配对记录与锁文件先取上游，再由生成器、`verify-translation-pairing --write` 与 `pnpm install` 恢复 Hemi 条目。
- 迁到上游新位置：`executionTarget` 的 header 准入与写入随上游校验抽取迁入 [validation.ts](packages/core/session/src/validation.ts)；`workspaceFileScopeOf` 在实时与冷态两条路径保留「显式目标不得借用 Host 回退根目录」的拒绝并携带 `executionTarget`；[沙箱策略](packages/sandbox/sandbox-policy/src/index.ts)的根目录改由上游工作目录服务查找后，显式目标无根即拒绝且仍不继承部署额外可写根；`showSettingsSection` 由 `webserver/index-inject` 页面全局迁为同步 Config 的 volatile 字段（[HemiModelsNavigationConfig](packages/client/ui-settings-models/src/types.ts)，`ModelsConfig` 与上游一致，缺省 true，只控制原生模型导航入口，编辑器工厂保持注册）；[桌面拖出](apps/desktop-host/src/file-drag.ts)与[开发启动](apps/desktop/scripts/dev.ts)采用上游的 `workspaceFiles.scopeOf` 与 `prepareDevelopmentState`（开发状态目录随上游移到 `.desktop-dev`），带执行目标的会话仍只经自身执行文件系统读取。
- 接受上游删除：`experimental/personalized-recommendations` 包、`ui-settings-models/src/onboarding-config.ts`。Hemi 遗留事件 `hemi-memory/summary-request` 经共享 `Message` 类型跟随上游来源变更，登记同版本持久化确认 [2026-11-26-hemi-summary-request-cua-sources](docs/persistence-changes/2026-11-26-hemi-summary-request-cua-sources.md)：无写入方，用量投影只读 `config`，会话恢复不校验该事件数据。
- 随上游行为更新的测试：`ui-open-in-app`（原生操作携带 Session 身份；未知会话不提供原生行，上游关联刷新用例改为已知默认环境会话）、`ui-chat`（夹具为运行图案插槽回退原生图案；打开失败时分页器不再调度）、`ui-settings-general` 的产品设置节列表与设置对话框三份快照（`remote-connection` 位于 `agent-presets` 之后、`hemi-skins` 与 `hemi-backup` 之前，移除早已不存在的 `hemi-memory`）、`ui-conversation` 新夹具补 `describeFailure`、SSH 验收用例的 PTC 程序改为上游新默认执行模式的 REPL 完成值写法（远端载荷在新模式下可用）、独立安装层 `plugins/hemi-model-routing/standard.patch.yml` 重新同步。同时修正 Hemi 侧既有失配：`ui-chat` 中文 README 摘要节重复的运行图案段落、`ui-workspace` 样式测试读取全部触控媒体块、`ui-settings-models` 删除失败用例改用共享安全摘要、Web `openSettings` 同时支持独立设置按钮与账号菜单两种入口（独立齿轮按钮退役后 Hemi 的辅助函数与 `settings-chrome` 的一处改动已过期）。
- 环境与核对：上游 Node 下限提高到 `^24.22.3 || >=26.13.1`，Electron 44.11.5；Hemi `customizations` 的 Electron 范围同步为 `^44.11.5`。合并上游时核对：`scopeOf` 调用方是否都接受带执行目标的 scope；`showSettingsSection` 在上游同步 Config 结构再变时的缺省值；PTC 执行模式默认值再变时 SSH 远端载荷与验收用例的程序写法；Hemi 宿主环境中运行 Electron 验收用例需清除 `ELECTRON_RUN_AS_NODE`。
- 既有问题（合并前已存在，本次未改）：`hemi-routing-settings` 的 `internal/config` 钩子用 `Config(raw)` 复校验时抛出 schemastery 的错误类型，Loader 追溯钩子读取 `issues` 失败，非法角色配置的写入表现为 `TypeError`（`loader-composition.spec.ts` 一项失败）；`llm-deepseek-account` 的 5 条 Hemi 用例未加载上游 2026-11-15 起必需的 `DeepSeekAuth`；`ui-settings-account`、`ui-settings-general` 的 `section-icon`、`ui-subagent`、`liveshare`、`ui-theme` 样式规则、`office-kit` 的 `remote`、`session-controller` 的 `remote-access`、`bundle/web-app` 的 `product-analytics`、`api-catalog`、语言字典对等（Hemi 界面缺 6 种扩展语言）、工作区约束（`customizations` 的 `files` 白名单）、桌面 `purge-command`、`webworker-runtime` 的构建产物导入等用例与 Hemi 的既有设计或过期断言不一致；真实 sshd 用例在全量并发下偶发；Web 场景 `hemi-model-access`（对比度断言）与两个 Desktop profile 场景（脚手架 overlay 缺失）仍失败。
- 验证：`typecheck` 5 项、`build` 11 项、`doc-sync` 43 项通过；全部生成器重跑后收敛，翻译配对 1436 对一致，持久化历史 70 个根与 36 条记录一致。完整单元测试 3074 个文件 63068 项，失败项均属上一条的既有问题或全量并发下的偶发。Chromium 与 WebKit 真实浏览器回放：上游 `settings-chrome` 20 项与 Hemi 的备份错误、原生角色、SSH 服务器、VVCode、模型设置、强度选择、品牌、桌面启动、模型推理场景通过，`hemi-new-api-browser` 在真实 Electron 中通过；品牌、桌面启动、模型推理三处录制快照随上游变化重新录制（设置节更名与记忆入口移除；系统提示分段与 `time-context` 消息）。没有请求真实模型，未替换已安装的应用。

## 2026-11-18 · 合并上游 DSH 0.2.2-rc.4

- 合并上游 DSH 0.2.2-rc.2…rc.4（tag dsh-v0.2.2-rc.2 至 dsh-v0.2.2-rc.4，2178 提交）。211 处冲突全部解决：源码按并集保留 Hemi 窄接入（执行域租约、`ignorable` 事件标记、displayTitle 投影、共享安全摘要、Codex 传输诊断、按 Agent 上下文选择 fs 等）；生成目录先取上游，待 `gen-client-catalog` 等重新生成后由生成器恢复 Hemi 条目。
- 退役（上游提供等价机制后移除窄接入）：会话手动未读（上游 `ui-session-status` 提供 `sessionStatus/mark` 菜单项、Host 共享已读状态、toggle 与权限检查；删除 `packages/hemi/session-unread-ui`、`ui-session` 手动未读接口与专属 e2e；行为差异：上游统一 completionUnread 语义，不再区分手动标记与自动完成文案）、`ui-settings-account` 齿轮按钮（上游恢复菜单 Settings 项）、InputBar 前景变量（上游 `--dsw-alias-label-on-color` 等价；`ui-hemi-skins` 经典皮肤覆盖改指该 token，发版前需真实浏览器复核经典亮暗配对）、`client/web` base.css 拖拽复位（上游 universal initial 复位更严格）、`flatMenu` 槽位、`publicationSourceAllowlist`、Office 资产准备与 desktop-host Office 引擎（上游 office-kit 自解析加侧车构建）。
- 迁移：office-to-pdf 并入上游 office-kit。上游延迟 reader 直连 Host fs；本补丁移植进 office-kit 的 reader（显式目标不触碰 Host 文件系统、租约覆盖整个懒读取），外层授权继续走 `workspaceFiles`。
- 文档与预算：architecture.md 的执行 provider 句迁回 agent-loop README（英中同步），architecture 回到上游文本；根 `AGENTS.md` 上限 2080→2095（fork standing order 一行，上游自身已零余量）；生成物文档取上游过渡，待生成器与 doc-sync 收敛；`ui-session` README 手动未读段删除，配对 1384 项复查通过。
- 合并核对新增：`files-body` 上游「未分类失败透传消息」用例与共享安全摘要规则互斥，未并入；`ui-sidebar-files` 的 `error.unavailable` 键暂无消费者（保留观察）；`desktop-policy-environment.mjs` 允许 undefined 返回，上游新调用方需容忍。本次合入的类型检查、build 与 doc-sync 在合并提交后执行。

## 2026-11-05 · 覆盖层退出拖拽收集（Toast / DropOverlay）

- `packages/client/ui-primitives/src/Toast.module.css` 的 `.toast` 与 `packages/client/ui-attachment/src/DropOverlay.module.css` 的 `.mask` 增加 `-webkit-app-region: initial !important`（带 Hemi fork 注释）。两处均为门户到 body 的纯视觉覆盖层：顶部 toast 覆盖标题栏拖拽带、拖入遮罩覆盖整个窗口，被壳的 darwin `body > :not(#root)` no-drag 规则收集后会抹掉拖拽矩形与原生双击最大化（Hemi Backdrop.module.css 已确立同一退出方式）。
- 命中测试不变：toast 仍 `pointer-events: none`、动作按钮 `pointer-events: auto` 且保留壳的交互 no-drag 规则；遮罩仍透传拖入事件。
- 验证：`pnpm exec vitest run packages/client/ui-primitives/tests/toast.client.spec.tsx packages/client/ui-attachment/tests/drop-overlay.client.spec.tsx` 全部通过（新增各 2 项 CSS 断言：退出声明存在、click-through/可点性保持）。这些是 CSS/几何断言，非 Electron 原生拖拽行为验证；原生双击行为需在运行中的桌面窗口人工确认。

## 2026-11-05 · 备份独立设置页

- `packages/hemi/backup-ui` 改用原生 `settings.section` 插槽，注册独立的「备份 / Backup」导航入口，位于记忆页之后；移除原先的 `settings.general.item` 卡片注册。沿用原有备份组件、Remote、配置与恢复流程，页面使用本地化区域名称。
- 本次没有修改上游设置框架、插槽定义、核心或桌面壳；既有插件装配不变。中英文 README、升级指南与独立安装层的说明同步使用独立备份页入口。
- 注册测试覆盖中英文标签、通用页不再重复注册，以及先撤下设置页再卸载 Remote。`pnpm exec vitest run packages/hemi/backup-ui/tests` 两项通过；`build:artifacts` 八项和随后 `build:check` 两项通过，限定 UI 源码与测试的 lint 通过，相关文档配对及升级指南检查通过。
- 当前运行的桌面开发窗口经页面刷新后，已实际点击「设置 → 备份」，独立页可见且无页面异常；不重启 Host、不执行会话输入、不更新安装版应用。截图保存在本机临时目录，未提交用户界面内容。
- 独立安装冒烟 `node plugins/hemi-backup/tests/installed-smoke.mjs .artifacts/hemi-backup-tab-complete` 11 项通过，覆盖导航点击、备份恢复及重启后的目标加载；启动弹窗和异步状态加载均通过可观察状态等待。
- 上游合并核对：继续使用 `settings.section` 提供导航和页面挂载，保留本地化标签及卸载顺序，独立安装与产品内置组合都只注册一个备份页。

## 2026-11-05 · 备份与恢复的数据保护

- 归属：`packages/hemi/backup` 持有采集、流式打包、归档校验与恢复策略；`packages/hemi/backup-ui` 持有恢复说明与本地化文案。`plugins/hemi-backup` 继续作为独立安装层，测试使用隔离 profile，不写入用户数据。
- 已有 Session 目录保持原样，不移动、覆盖或删除本地代际，也不向已有目录增加备份代际；不同或额外的备份文件保存到 `restore-safety/restore-*/dsh/sessions/`。缺失的 Session 目录通过同卷临时文件和排他链接发布，遇到并发创建保留现有文件。该策略不接管原生调度、队列、取消或写锁。其他数据保留逐文件合并策略，跨卷移动先完成复制；失败报告保留部分恢复的不确定性和安全副本位置。
- manifest 通过 Zod 校验；分卷名在读取或下载前校验。解压器校验普通路径与 GNU 长名、tar 校验和及结束标记，拒绝目录穿越、绝对路径、Windows 别名、链接、重复文件和白名单外的数据。直接恢复调用也校验路径。
- 打包统一由 Node pipeline 传播源读取、压缩与输出错误，关闭分卷后清理未完成集合；失败不会继续上传或执行保留清理。采集新增实际记忆目录 `hemi-memory/`，保留旧 `memory/` 的读取范围。
- 上游文件：本次修复未新增或修改 DSH 核心、API、桌面壳及原生持久化实现；`pnpm-lock.yaml` 由 pnpm 更新备份包的 Zod 依赖。现有装配仍位于 `packages/bundle/web-app/cordis.patch.yml`、其 `package.json`、聚合 tsconfig 和路径映射；这些是既有插件解析与构建登记，不需要新增扩展点。独立安装层与内置组合不得叠加注册。
- 升级行为见[备份恢复指南](docs/upgrade-guide/v0.2.2-alpha.3/hemi-backup-restore/guide.zh.md)。旧归档保持可读，但无法补回当时未采集的 Hemi 记忆；迁移前需重新备份。未修改 Session 格式、持久化类型、Remote 方法或字段。
- 合并上游时核对：现有设置插槽与 Remote 挂载/卸载可用，备份行能被 resolver 解析，Session 目录布局与原生排他发布行为仍相容；保留本地代际与并发写入句柄的回归测试，重跑独立安装、恢复与重启校验。若上游提供等价备份入口，评估移除既有装配登记，避免重复安装。
- 实际验证：Node 24.14.1 下 `pnpm exec vitest run packages/hemi/backup/tests packages/hemi/backup-ui/tests` 45 项通过，包含打开的写入句柄、备份额外代际、并发排他发布、越界路径、分卷名、读取/磁盘写入失败、跨卷移动与三类记忆恢复；恢复说明的中英文预期文本保存在 UI 包的 `tests/expected/`。归档流程不产生模型输入或新的 Session 事件。
- 构建与安装：`pnpm exec tsc -b packages/hemi/backup packages/hemi/backup-ui`、两个包的 `bundle`、`pnpm run build:check`（Host/Client 两项）与限定备份源码和测试的 `scripts/run-oxlint.ts` 均通过；`node plugins/hemi-backup/tests/installed-smoke.mjs .artifacts/hemi-backup-safety-isolated` 11 项通过，使用独立 `DSH_HOME` 和 `DSH_AGENTS_HOME`，覆盖 tarball 安装、设置页、备份、三类记忆恢复及重启。升级指南检查、三个相关文档配对检查及 diff 空白检查通过。
- 全仓剩余阻塞：最新 `build:artifacts` 和 `verify-package-dependencies` 在未涉及本修复的 `hemi/model-access/src/index.ts:82` 遇到 TS2322（只读 `input` 数组不能赋给可变 `ModelOptions`）；没有为此修改接入功能。`doc-sync` 为 40 通过、3 失败：现有 Hemi 服务角色分类缺失、文档配对记录不同步、站点缺少 `reference/subsystems/workflow.html`。本次三个文档配对已单独通过。未运行真实 WebDAV 或 Windows 验证，也未更新用户安装的应用。


## 2026-11-05 · 恢复原生子智能体委派行为

- `packages/subagent/tool-subagent` 的源码和说明恢复 DSH 基线，移除额外的等待配置、后台参数、前台取消联动和直接答案回执。standard 与四个角色 preset 使用原生异步委派。
- `packages/subagent/subagent` 只保留角色模型选项钩子及绑定后的能力校验。Hemi 插件仍按角色绑定供应商、型号和推理强度，不改变已发布子任务的生命周期或完成通知。
- 历史同步工具回执仍由 Hemi 用量组件读取，不改写已有会话。新委派按原生会话目录参与全会话用量汇总。

## 2026-11-05 · 设置独立入口（ui-settings-account）

- 上游 `packages/client/ui-settings-account`：账号下拉菜单移除 Settings 项，账号行末尾新增独立齿轮按钮直接打开设置（Tooltip 本地化标签 + `settingsShortcut` 键帽/`aria-keyshortcuts`）；折叠侧栏内 36px 账号与设置按钮纵向堆叠。菜单保留意见反馈与登录/退出。同步更新测试、菜单快照与 README（中英）。

## 2026-11-04 · 角色路由插件（hemi-routing）

新增自有包：
- `packages/hemi/routing/`：host 提示词插件。Config = `roles: {角色名 → {provider, model, reasoningEffort?}}`；apply 把角色→路由表渲染成系统提示词段（锚定 TOOL_SUBAGENT 段序），指导主代理在 subagent 委派时按角色显式传 provider/model，未列角色继承父路由，路由被会话策略拒绝时回退。路由权威仍在 Plugins 页"子代理"设置（allowedModels 会话策略），本插件只做角色语义层。

改动的上游文件（2 处）：
1. `tsconfig.host.json`：references 增加 `{ "path": "./packages/hemi/routing" }`。
2. `packages/bundle/web-app/presets/standard.patch.yml`：persona 行后新增 `hemi-routing` 行（示例角色表指向当前默认路由，用户按需改）。
3. `packages/bundle/web-app/package.json`：dependencies 增加 `@deepseek-ai/dsh-hemi-routing: workspace:*`（resolver manifest——必需，见顶部规则）。

验证：单元渲染（role 表→提示词段文本、空表不出段）+ 全量构建 10 gates + dev 新会话零报错。

语音（hemi-voice）：按用户决定砍掉不做，需求原文留档。

## 2026-11-04 · 外部插件抽离试点（结论：部分可行，dev 运行时有墙）

试点内容：把 hemi-skins 从 bundle 锚点模式抽离为"独立构建 → tarball → profile 安装"。

已验证可行：
1. **独立构建**：`pnpm --filter @deepseek-ai/dsh-client-ui-hemi-skins run bundle` 产出正确闭包格式 client.js（1.45MB 含背景图资产），不依赖聚合构建；
2. **打包**：`npm pack` 出 tarball（workspace: 协议会被 pnpm 重写为实际版本）；
3. **profile 安装**：tarball 可装入 profile node_modules + 激活行写进 profile 用户补丁层（`$DSH_HOME/profiles/desktop/cordis.patch.yml`，用户数据非源码）；
4. **仓库锚点可完全拆除**：拆除后 `pnpm run build` 聚合构建全绿（上游纯净）。

阻塞点（未解决）：
5. **dev 运行时不加载 profile 安装的 client 插件**：boot roster 无入口、无响亮报错。dev 的 client 批次来自 bundle/dev 项目集；profile 外部插件是**打包版**的能力（自带 `resources/runtime/cli/bin/dsh` 才能对 desktop profile 执行 plugin add——源码 CLI 在 `apps/cli/src/args.ts:83 rejectElectronProfile` 无条件拒绝 profile 名 "desktop"）；
6. npm 上 `@deepseek-ai/dsh-client-*` 最新仅 0.0.1-rc.1，远落后 fork 的 0.2.2-alpha.3——仓库外构建拿不到新版类型，外部独立构建路线不现实。

当前决策：**恢复 3 个锚点**（bundle 内置，产品组成），皮肤包保持"标准插件格式、随产品 bundle 分发"。外部插件路径留待：产出打包版后验证 `plugin add` 全流程，或上游开放外部构建工具链后再评估。语音（hemi-voice）按用户决定砍掉不做。

其他发现：dev 桌面多实例会抢 9222/9229 端口（后启动的绑定失败但应用照常跑），重启前务必先停旧实例，否则探针会打到旧窗口得出错误结论（本轮踩过）。

## 2026-11-04 · 皮肤主题（P0-2 第一步）

新增自有包：
- `packages/client/ui-hemi-skins/`：Hemi 六套皮肤 → DSH 别名 token 主题 + `overrideTokens` 持久覆盖层（token-only v1，默认应用 `cafe-blue` 晴海蓝），已实测 body 内联 token 生效。

改动的上游文件（3 处，均为单行登记）：
1. `tsconfig.client.json`：references 增加 `{ "path": "./packages/client/ui-hemi-skins" }`。
2. `packages/bundle/web-app/cordis.patch.yml`：`ui-brand-official` 行后新增 `ui-hemi-skins` 行（带 fork 注释）。
3. `packages/bundle/web-app/package.json`：dependencies 增加 `@deepseek-ai/dsh-client-ui-hemi-skins: workspace:*`。

机制结论（重要）：
- **第三方主题激活必须用 `ctx.theme.overrideTokens(source, {token:{light,dark}})` 覆盖层**；`setTheme('<第三方id>')` 只改内存偏好，宿主设置 schema 只认 light/dark/system，下一次 adopt 会打回内置值（实测复现）。
- 双半包（如 ui-theme）的 tsconfig 引用要指到 `../ui-theme/tsconfig.client.json`，指到包根会报 composite 错。
- 首次构建后启动，插件行进了 boot roster/批次但模块未执行；重建+重启后正常执行（怀疑批次 rev 缓存/HMR 旧态），如再遇到先重启一次再排查。

已知取舍：v2 已含背景图+题字（backdrop.ts 固定层 z-index:-1，webp 走 lib/assets 内容哈希产物；经典皮肤无素材自动隐藏）。上游文件改动仍只有 3 处。待办：待机动画 webm、头像、icons 替换；包内有一处未引用的旧 backdrop.css（rm 被确认门拦，待手动清理）。

## Hemi 模型与路由设置页

- `packages/hemi/model-settings-ui` 通过 `settings.section` 的 `models` 优先级接管页面，保留同一导航入口。桌面 profile 加载；其他 profile 可以通过补丁启用。
- `packages/hemi/model-settings` 通过现有 LLM runtime 测试已保存的型号，使用独立的测试提示，不执行工具或写入会话。
- DSH 的供应商编辑器提取为 `settings.models.editor` 工厂，保持原有凭据、模型编辑、添加和扩展插槽。设置导航使用插槽当前生效条目，避免接管时出现两个模型菜单。

## Hemi 模型接入设置页

- `packages/hemi/model-access-ui` 注册独立的「模型接入」入口，由桌面 profile 启用。
- `packages/hemi/model-access` 复用 DSH OAuth 和凭据存储，接入 ChatGPT Codex 与 GLM Coding Plan 的额度查询，并迁移 GLM 的项目令牌续签和签名推理。DSH Pi 适配器入口只额外导出已有的配置和凭据工具。
- `packages/hemi/customizations/src/desktop-new-api.ts` 将 New API 登录视图嵌入桌面主窗口。用户确认计划后创建并验证令牌，Host 一次保存同批路由，导入中断后可核对创建结果并恢复。已有令牌导入仍可使用。

- 「模型接入」使用独立设置 ID，提供 Hemi 订阅、New API 和 API Key 三种接入方式。DSH 原模型编辑器及「模型」设置入口保留，桌面 profile 沿用原生导航默认值，自定义页面提供路由与连接测试。

- 原生入口验证：移除 `packages/bundle/web-app/cordis.patch.yml` 的桌面隐藏配置，并在当前开发 profile 显式启用 `showSettingsSection` 以热更新。真实 Electron 已打开「模型」页，确认供应商编辑和添加入口可见、「模型接入」仍保留。构建产物通过；聚合类型检查受已有皮肤测试类型错误阻塞，`doc-sync` 受已有 JSDoc、链接、翻译配对等错误阻塞。合并上游时保持原生入口默认可见。

- 模型接入提供逐型号删除与拉取添加，订阅额度紧邻账号名称。Pi 适配器增加可选 hiddenModels，供清空型号时保留连接与凭据，默认沿用原目录。

## 2026-11-05 · 原生角色子智能体

- `packages/hemi/routing` 移除自定义 `hemi_delegate`；根设置服务通过通用 `subagent/resolve-agent-options` 扩展点，按所选角色绑定用户配置的模型和推理强度。保留自动/固定模式、回合快照与手动选型的行为。
- `packages/bundle/web-app/presets/hemi-roles.patch.yml` 注册 explorer、oracle、fixer、designer 四个原生预设，分别组合 persona 与工具。standard 的原生 `subagent` 暴露角色枚举，启动后立即返回子代理 ID，结果沿原生收件箱通知交付。
- 上游仅保留通用模型选项扩展点；`tool-subagent` 恢复上游源码与工具协议，不增加等待、取消或交付分支。角色子会话、团队任务、消息、恢复和树状管理使用原生服务。
- 原来的历史工具记录保留可读，不改写用户会话。

## 2026-11-05 · 会话全部模型用量

- 在 `packages/hemi/routing/src/usage.ts` 注册自有 `hemiModelUsage` 投影，按供应商/模型累计实际调用，保留输入、输出、缓存读写、推理和上游总量；含重试与有记录的压缩/记忆摘要，不重复计算 fork 继承历史。
- `packages/hemi/routing-ui/src/client/usage/SessionUsage.tsx` 替换底部用量组件，递归汇总原生子会话目录，展示各模型数据及缺失状态。面板打开时自动刷新，支持历史记录与窄屏，无需改动 DSH 用量组件。

## 2026-11-05 · 桌面热更新后的启动清单

- 桌面启动 IPC 改为每次向当前宿主请求实时 index injections，避免重放首次启动时的插件版本地址。原来的旧资源被宿主淘汰后，页面重新加载仍可取得当前资源。
- 通过现有私有控制 IPC 读取，不新增 HTTP 接口；返回前核对宿主身份与地址，拒绝混用更换前后的宿主数据。
- 桌面启动/进程通信 200 项回归、浏览器三轮旧资源失效后重载、真实 Electron 三轮更新重载验收通过。涉及主进程，开发应用需完整退出后重新启动一次。

## 2026-11-05 · 模型拉取弹窗与能力编辑

- `packages/hemi/model-access-ui` 复用标准 Modal，统一 API 与订阅的拉取弹窗，提供搜索、当前筛选结果全选和确认添加。模型设置编辑显示名称、上下文长度、最大输出 token 和文本／图片输入；新建连接的改动随连接确认保存，已接入型号使用独立设置弹窗。
- `packages/hemi/model-access` 按设置版本保存编辑字段，保留协议、推理、兼容选项和其他型号顺序。普通连接沿用 `llm-pi-ai` 模型字段，自有 GLM 适配器通过 `subscriptionModelOptions.bigmodel` 应用覆盖值；清空可选值恢复继承。输入类型继承沿用 DSH 的空数组表示，不把已有连接误判为非法输入。
- 上游手写改动仅为 `scripts/gen-cordis-catalog.ts` 登记两个 Hemi DTO 的文档所有者；现有原生编辑器工厂不提供独立逐模型表单，因此弹窗和编辑逻辑留在 Hemi 插件内，未修改 DSH 编辑器或适配器。配置及 Cordis 文档由声明重新生成。合并上游时核对模型字段和继承规则，若提供可复用逐模型工厂则评估替换本地表单。
- 验证：构建产物、聚合类型检查、9 项模型字段验证、API 与 GLM 真实 Loader/浏览器组合回归通过；新增两份 UI 预期输出，390px 浅色／深色弹窗已检查，当前 Electron 开发窗口已重启并验证新接口读取，停留在「模型接入」。导出 JSDoc 和本次目录／配对检查通过；全仓 UI 文案检查仍有其他页面的 5 处已有硬编码。`test:gui` 为 728 文件通过、12 文件失败，失败涉及既有客户端测试运行时缺少 Hemi routing 解析及皮肤／用量样式规则，未修改这些功能。

## 2026-11-05 · 订阅型号实时拉取

- `packages/hemi/model-access` 每次查询都请求服务端，移除订阅候选型号的内置目录来源。Codex 查询账号 `/backend-api/codex/models`；Claude 支持鉴权型号分页；Copilot 查询当前代理端点并采用线上可选策略；GLM 读取 ZCode 在线个人／团队 Coding Plan 发布目录。查询失败明确报错，不回退旧候选；公开目录不携带账号凭据，下载仅接受官方 CDN 且不跟随重定向。请求预算和外部客户端版本由 `subscriptionDiscovery` 配置。
- GLM 新型号沿用原有签名传输，并通过已有 Pi 适配器解析默认参数；已有型号的推理能力和用户覆盖值保持原样。移除已有型号不依赖外部目录可用性。拉取弹窗增加「刷新」，重新请求后清除旧候选和未确认选择，不修改已保存的型号。
- 手写行为改动均留在 Hemi 插件与自有浏览器用例；配置、Cordis 和客户端目录从声明重新生成。合并上游时核对官方型号接口、外部版本及 GLM 发布目录结构，不以本地静态列表掩盖不兼容。
- 验证：构建产物、16 项字段／订阅单元测试、两项真实 Loader／浏览器回归与预期输出重放、43 项文档检查通过；已用公开服务验证 GLM 控制面和 CDN 来源。聚合检查 Host 通过，Client 受已有 `ui-settings-models/tests/apply.client.spec.ts` 类型断言错误阻塞。任务结束后已重启当前开发版，真实 Codex 账号查询成功并显示 5 个未接入候选，GLM 在线目录查询成功且无新增候选；未修改账号型号选择，未执行真实模型推理。

## 2026-11-05 · DeepSeek 账号接入订阅页

- `packages/hemi/model-access-ui` 在「订阅」tab 中由同一个 `SubscriptionCard.tsx` 渲染所有订阅；DeepSeek 用充值余额和赠金余额代替额度进度条。额度与余额共用 `UsageRefreshButton` 图标、Tooltip 和刷新期间的禁用状态。登录后自动读取型号，共用型号设置、测试、删除及搜索勾选添加弹窗；删除全部型号仍保留登录、余额和型号覆盖值。
- 上游 `ui-settings-account` 增加通用 `account.connection` factory，遵循原生账号权限和插件生命周期；`AccountSection` 保留默认视图。已有登录引导入口不能展示已登录状态与余额，因此增加这个可复用入口。Hemi 的 `DeepSeekSubscription` 适配原生状态、操作及余额格式化，`AccountSubscriptionCard` 读取已选型号，再进入共用卡片。登录凭据与侧边栏账号共享，退出沿用原生任务影响确认。
- 原生 `llm-deepseek-account` 增加通用可配置 `selectedModels`：默认 `null` 沿用全部可服务型号，空数组明确隐藏全部型号；型号筛选更新会通知原生目录。注册模型发现能力，重新读取全部可服务候选，允许重新添加已删除型号；拒绝替换端点、协议和凭据。`llm-deepseek` 缓存增加显式 `reload`，合并并发请求，保留失败前的可用目录并向发现调用方报告失败。LLM 模型发现请求的 JSDoc 改为由适配器决定缓存与请求策略。上游不导入 Hemi 代码，原生能力准入及默认运行策略保持原样。
- Hemi Host 通过提供方声明的设置路径持久化选择与 `modelOverrides`，不建立 Pi 同名路由。合并上游时核对账号 factory、访问权限、原生发现和目录缓存；若上游提供等价接口则评估移除对应扩展。相关目录与文档从声明重新生成。
- 验证：63 项原生目录／账号／订阅测试、15 项模型操作客户端测试、740 文件 GUI 回归通过；DeepSeek keyless 真实 Loader／浏览器 refresh 与 replay 覆盖登录、模型列表、工具调用、型号设置、删光并恢复、余额刷新、窄屏及退出。构建产物及 Host／Client 聚合检查通过；GLM keyless 真实 Loader／浏览器回归覆盖相同的额度刷新控件及型号管理。局部 lint 通过。首次文档检查 41／43 通过，余下两个为持久化目录行号过期；重新生成后持久化历史检查通过。再次 doc-sync 遇到本地文件读取阻塞，独立读取 `.git/config` 和无关包清单也超时，已停止本次检查，未计为全量通过。

## 2026-11-05 · 订阅拉取型号图标

- `packages/hemi/model-access-ui` 的订阅卡片将拉取型号入口移到重新授权之前，使用现有下载图标及本地化 Tooltip。`ModelPicker` 增加可选紧凑入口，继续使用原来的搜索、刷新和确认添加弹窗；API 连接保留文字入口。本次改动只在 Hemi 插件内。
- 验证：本包 TypeScript 编译与客户端 bundle、局部 lint、客户端操作测试、DeepSeek 真实 Loader／浏览器 refresh 与 replay 通过；390px 布局已检查。当前 Electron 的 DeepSeek、GLM 与 Codex 卡片均已显示图标入口。全仓聚合检查遇到并行改动中的缺失构建声明；doc-sync 检出其他目录过期及文档标记缺失。已停止余下全仓检查，未计为通过；本次文件的导出 JSDoc、配置目录、客户端目录及翻译配对检查通过。

## 2026-11-05 · 收起原生账号与模型导航

- 原生账号插件增加默认开启的通用 `showSettingsSection`、`showLauncher` 配置，只控制账号设置和侧边栏入口，不停用账号状态、登录、通知或 `account.connection`。桌面组合关闭这两个入口，并使用已有配置关闭原生「模型」入口；Web 默认行为保持原样。Hemi 的账号操作集中在「模型接入」订阅卡片中。合并上游时核对原生入口配置与权限生命周期，有等价接口时移除本地扩展。
- 验证：35 项账号配置与注册测试、Host／Client 聚合检查、隐藏导航的真实 Loader／浏览器验收通过。当前 Electron 已完整重启，确认账号 tab、模型 tab 和侧边栏用户信息均已隐藏，「模型接入」中的 DeepSeek 余额与型号仍可用。全量 GUI 首轮出现超时，9 个失败文件单独复查的 185 项全部通过。
- 提交检查保留全仓 `doc-sync` 失败记录：未改动的 README 章节和 Agent Notes 格式检查未通过。本批次局部 lint、浏览器验收及其重放通过；全量 GUI 首轮的 9 个失败文件复查全部通过。

## 2026-11-06 · 通用 Desktop 启动

- `packages/hemi/model-settings` 提供显式启用的 workspace 启动策略和本地首次引导状态，`model-settings-ui` 复用 `settings.onboarding`，提供「配置模型」与「进入工作区」。配置完成标记先持久化，失败可重试；已有默认模型或旧引导完成记录的用户跳过介绍。引导不读取账号、余额或凭据。
- 品牌与多语言加载文案归 `packages/hemi/customizations/release/identity.mjs`，加载样式归 `src/desktop-startup.css`。`client/web` 的 `BootPage`、`AppWebEntry` 与 Web 入口只接收通用可选展示参数；加载界面早于插件激活，不能使用已激活的 UI 插槽。显式打包标记选择 Hemi 加载展示；未标记的开发构建保留原生加载页。原生账号欢迎页不作品牌替换。
- Electron Host 通过 customizations 读取插件策略，并经 ready IPC 发送通用 workspace/locale 参数。`host-process` 校验 IPC，`main` 在该模式直接打开工作区，不启动原生账号欢迎页、账号启动监听或账号 locale bootstrap；取消退出也不回到账号欢迎窗。没有策略时保留原生启动。`ipc`、`preload-app` 和 `main` 提供可选、发送方受限的系统浏览器打开能力，拒绝非 HTTPS／本机 HTTP、URL 凭据和不受信任发送方。
- 原生 `ui-settings-account` 增加默认开启的 `desktopOnboarding`、`initializeDefaultModel`、`nativeSignIn` 配置。Hemi Desktop 在组合层关闭三项；DeepSeek 仍使用原有订阅卡片与账号服务，登录由通用系统浏览器能力完成，登录和退出不改变全局启动页或默认型号。账号插件缺席时，Hemi 的订阅 factory 使用空 fallback。Hemi 组合默认停用账号关联的产品分析与遥测导出插件。
- `agent-default-model` 支持 provider/model 同时为 null，并在加载和设置更新时拒绝半配置。Session 目录以 null 表示无默认型号，空会话通过 live accessor 继承之后保存的选择。`session-controller` 在入队和附件接纳前拒绝无型号提示，并提供通用 `agent/before-user-prompt` 扩展点，让 Hemi 自动路由插件选出首个型号；没有更改原生循环调度。输入框本地化提示并保留草稿。原生账号初始化显式传入 provider，headless/webhook 在依赖默认型号时明确报错。`AgentOptions`、压缩上下文和 subagent 配置类型同步更新。
- 上游保留文件为启动宿主、原生账号 UI、默认型号／Session API 与其直接消费者；品牌、首次引导、自动路由和产品组合决策留在 Hemi 自有目录。`ui-primitives/Input` 移除重复的 className 字段，继承原生 HTML 属性类型；Web 测试在 client/host 编译面分别排除和登记。新增升级指南说明可空默认值及显式 provider 参数，目录从源声明生成。
- 合并上游时核对：可空默认型号的全部消费者、首个提示准入与自动路由、原生账号配置默认值、ready IPC 的可选性、Desktop Host 启动适配的构建内联及打包依赖闭包、无账号插件的订阅 factory、沙箱 preload 和冷启动品牌参数。上游提供等价扩展点后移除对应适配；不迁移或重写用户账号、凭据和 Session 历史。
- 验证：最新 `build:artifacts` 的 8 项与随后 `build:check` 的 Host／Client 两项通过，`doc-sync` 的 43 项、客户端文案检查和定向 lint 通过。默认型号、账号 UI、自动路由、无型号提示、桌面启动及进程通信的定向回归通过；headless／webhook 的 93 项回归和 4 项已构建沙箱 preload 检查通过。无 DeepSeek 账号插件的真实 Loader／浏览器首启与快照重放通过，覆盖引导、模型设置、发送前拒绝、保存默认值、空会话继承和刷新；浅深色截图已检查。未执行真实模型推理，未替换已安装应用；主进程改动需完整退出并重启开发版。

## 2026-11-07 · Desktop 启动依赖读取

- 旧 HFS 磁盘映像的冷读取会将小型清单读取拖到数百毫秒；原生安装依赖图逐项读取，使窗口长期停在加载页。`packages/boot/app-boot/src/profile.ts` 对物理文件系统使用有上限的并发批次，按原广度优先顺序提交成功结果；缺失的较早声明不抢占后续有效依赖，读取完成顺序不改变首个错误。pkg 虚拟文件系统继续使用原有同步文件操作。解析在插件挂载之前发生，现有插件扩展点无法处理此阶段；改动是通用启动能力，没有加入 Hemi 提供方分支。
- `scripts/client-build-environment.ts` 在 Git 已确认受跟踪改动时直接返回脏工作区状态，其他情况仍使用完整状态检查，保留未跟踪文件、子模块和无首个提交仓库的处理。此处属于构建工具，没有更改发布或模型策略。README 与双语记录同步更新；新测试归 app-boot 所有。
- 验证使用已准备的 SSD 普通目录；从原工作区原样补回迁移漏掉的 `ProviderUsage.tsx`。原生 Desktop 预览使用独立用户数据和匹配版本的已安装运行时资源，实际窗口已显示「欢迎使用 Hemi」及两个入口，保留在引导页。旧安装实例与账号配置未改动。
- 验证：287 项定向回归、格式修正后的 3 项并发／顺序回归、定向 lint、完整 `build:artifacts`、随后 Host／Client `build:check`、43 项 `doc-sync` 和无 DeepSeek 账号插件的浏览器快照重放通过。289 包的独立构建产物对照在每次读取固定延迟 5 ms 的模拟场景中，串行两次为 2179／2175 ms，并发为 135／134 ms，全部有序条目一致；虚拟文件系统回退结果一致。这是模拟 I/O 对照，不代表真实冷启动的加速比例。
- 合并上游时核对：依赖的广度优先优先级、同名包较早声明缺失、首个错误顺序、虚拟文件系统和读取任务收尾；上游提供等价读取策略后评估移除本地改动。

## 2026-11-07 · 沿用原生启动欢迎样式

- `packages/hemi/model-settings-ui` 的首次引导按原生 `apps/desktop/renderer/welcome.css` 的整页结构展示：上方品牌、中部说明、下方两个纵排的 240×44 按钮。移除悬浮卡片和重复品牌标题，保留共享 Modal 的焦点、Tab 与 Escape 管理；背景使用原生实色层，避免工作区半透明皮肤透出内容。Hemi 只拥有品牌文案、通用模型配置入口及完成状态，不引入账号或充值依赖。
- 移除 Hemi 的 `customizations/src/desktop-startup.css`、此前加在 `apps/web/src/main.ts` 的样式导入，以及 Web 对该适配包的开发依赖。加载页继续使用原生布局、尺寸和配色，仅通过已有展示参数改变品牌与本地化状态文案。本次没有新增上游扩展或持久化字段。
- 验证：8 项欢迎页／加载文案测试、无 DeepSeek 账号插件的真实 Loader／浏览器快照重放、定向 lint、8 项 `build:artifacts` 和随后两项 Host／Client `build:check` 通过；移除无用依赖后再次完成 10 项完整构建检查。43 项 `doc-sync`、包依赖检查和依赖目录检查通过。浏览器检查 1280×820、1024×660、600×600、360×640 下的整页覆盖、按钮位置和溢出，并检查浅深色截图；原生开发实例已加载新版，保留在欢迎页。未替换已安装应用。
- 合并上游时对照原生 Welcome 的字体、布局、按钮尺寸和主题令牌；若原生提供可配置的纯展示欢迎组件，再以该组件替换 Hemi 内的样式适配。

## 2026-11-18 · Codex 订阅拉取客户端版本默认值提升

- `packages/hemi/model-access` 的 `subscriptionDiscovery.codexClientVersion` 默认值从 `0.164.0` 提升到 `0.169.0`。Codex 目录接口按 `minimal_client_version` 过滤响应：实测同一账号 `client_version=0.164.0`／`0.165.0` 返回 10 个模型且不含 `gpt-6.2-sol`／`gpt-6.2-astra`，`0.169.0` 返回 12 个模型且二者在列（`gpt-6.2-sol` 声明 `minimal_client_version: 0.166.0`）。该字段继续可由 cordis.yml 覆盖，不改变请求实现、凭据或已保存型号。README 双语补充过滤语义并重录配对，配置目录从声明重新生成。
- 验证：订阅单元 8 项与 model-access 全包 235 项测试通过；`gen-config-catalog` 重新生成并通过 `--check`；`build:artifacts` 与随后 `build:check` 通过。合并上游时核对官方 Codex CLI 的发版节奏，保持该默认值不低于最新官方版本，避免新模型因版本门控不可见。

Hemi 黑白波浪 H 的源图由皮肤插件拥有，桌面与 Web 分发资源由 `customizations/release/render-artwork.mjs` 生成。builder 与 Web 构建通过窄适配选择资源，未启用 Hemi 发行身份时保留上游资源。侧栏、首页沿用已有品牌插槽；`ui-chat` 只新增通用运行图案插槽，不改变计时或播报。`client/locale` 在用户参数插值前按构建标题替换字典中的产品专名，不修改用户内容。Desktop 组合停用上游反馈、日志上报及相关入口；Hemi Host 插件提供被记录的产品提示身份，桌面启动适配提供请求归属环境设置。数据目录、应用 ID、更新地址和签名身份不变。合并上游时核对插槽卸载、字典与用户文本隔离、上报器缺席、资源构建选择和旧偏好路径。

上述分发接线保留在 `apps/desktop/scripts/electron-builder-config.mjs`、`package-target.ts` 和 `apps/web/vite.config.ts`；通用扩展保留在 `client/locale/src/client/index.ts`、`client/ui-chat/src/client/` 与 `llm/llm/src/attribution.ts`。`scripts/check-workspace-constraints.ts` 仅允许 Hemi 资源目录和 preload 所需的单个 CSS 源文件，并拒绝缺失资源或额外源码；Host/Client 测试归属由各自 tsconfig 显式声明。

品牌定制验证包括带 Hemi 标题的 `build:artifacts`、其后的 `build:check`、274 项定向单测、三个 Web 真实组合场景、43 项 `doc-sync` 检查及包清单约束；定向类型感知 lint 通过。全仓 lint 仍报告未修改文件中的六处既有类型断言问题。没有发布安装包或覆盖已安装客户端，macOS/Windows 原生安装效果仍需在打包后验证。

反馈入口回归使用 Web scaffold 的显式 `profile.name: desktop` 执行真实分发条件，不以覆盖层强制停用被测行；覆盖消息好／差评、会话更多菜单、输入框加号菜单及 `/feedback` 候选缺席，同时验证本地日志下载和 Markdown 复制入口保留。当前安装版仍需通过后续打包安装更新，源码测试不代表运行中的客户端已更新。

Hemi 侧栏名称由皮肤插件展示为 Hemi 与黑底白字 `dsh` 标签，标签复用原生 `Tag` 并在插件内等比例缩至标准标签的 50%，不改变共享标签尺寸。空图案占用者抑制原生侧栏 Logo 回退，插件样式按品牌插槽与侧栏切换按钮移除图案占位，并在折叠时保留原生展开图标；首页中部保留 Hemi 图案；运行状态使用空插槽隐藏原生鲸尾，不渲染品牌图标，状态文字、计时与播报不变。本次仅修改皮肤插件，不增加上游改动。运行图案的 8 项组件回归、独立运行状态浏览器场景、限定 lint 与中英配对通过；浏览器场景覆盖空图案插槽、计时推进及 390px／1280px 的明暗布局。全仓 Client 聚合检查的模型接入注册测试类型错误和独立侧栏标签场景的尺寸断言失败仍保留，未作为本改动的通过证据。合并上游时核对这两个公共属性选择器与图案宿主关系，以及运行图案的空占用者不触发回退，避免空白间距、不可见展开按钮或鲸尾重新出现。

## 2026-11-19 · 桌面左下角设置入口

- Hemi 桌面的设置入口是侧栏左下角的独立「设置」按钮，承接 2026-11-05「收起原生账号与模型导航」：`packages/bundle/web-app/cordis.patch.yml`（带 fork 注释）按 profile 关闭 `ui-settings-account` 的 `showSettingsSection` 与 `showLauncher`，账号菜单随之隐藏，由 `ui-settings-general` 的回退设置按钮承担入口；账号操作集中在「模型接入」订阅卡片。
- 上游 0.2.2-rc.1 恢复了账号菜单内的 Settings 项，因此 Web profile 保持上游默认（菜单入口可见），左下角按钮与账号菜单只在 Web 并存；桌面仅保留左下角按钮。此前的独立齿轮按钮定制已按退役记录移除，不以恢复。
- Web 脚手架的 hemi 浏览器用例用 overlay 行 `- id: ui-settings-account\n  config:\n    showLauncher: false` 模拟桌面入口：`hemi-branding.overlay.yml` 为先例，`hemi-model-settings`、`hemi-vvcode`、`hemi-model-access`、`hemi-memory-settings`、`hemi-preinstalled-plugins` 已带；`hemi-desktop-startup` 整体停用账号插件，回退按钮自然出现，无需该行。合并上游时核对回退按钮的渲染条件与 `showLauncher` 语义；上游提供等价入口配置时评估移除 overlay 行。
- 本条验证：补行后 `hemi-memory-settings` 与 `hemi-model-access` 第二条（桌面 New API 引导）通过；`hemi-model-settings`、`hemi-vvcode` 此前一轮已通过。`hemi-model-access` 第一条推进到既存的拉取弹窗主按钮对比度断言失败（单独复现，疑似合并后主题颜色函数与 canvas 取色不兼容）；`hemi-preinstalled-plugins` 的 scaffold 自身 overlay ENOENT 与 `hemi-desktop-startup` 的导航 golden 漂移（内置插件→插件管理、记忆移除）在不含本行改动与产品改动的基线同样失败，均属既存问题，不作为本机制的验证或反证。

## 2026-11-19 · API 接入预设新增 Magpie 本地网关

- `packages/hemi/model-access-ui` 的 API 接入编辑器供应商预设新增 `Magpie`：选中即填名称 `Magpie`、端点 `http://127.0.0.1:3425/v1`、固定网关 key `magpie`，协议保持默认 `openai-completions`；模型仍由「读模型」从网关 `/v1/models` 拉取，预设不注入模型 ID。为此预设元组从三元扩为可选第四元固定 key，并替换原 `preset[0] === 'ollama'` 特判，Ollama 与 Magpie 两个本地网关行为对称。
- 背景：Magpie（yetone/magpie）本地网关同讲 OpenAI Chat Completions／OpenAI Responses／Anthropic Messages／Gemini 四协议，覆盖 Hemi API 连接的协议白名单（`packages/hemi/model-access/src/key-profiles.ts` 的 `APIS`），订阅额度与多账号轮换在 Magpie 侧完成；预设只预填本机回环地址，不改变 model-access 的校验与保存路径。
- 验证：`key-editor.client.spec.tsx` 新增预设填充用例（填值断言 + 防抖后触发一次网关读）；`key-editor` 规格 8 项、model-access-ui 全包 135 项测试通过；`verify-client-ui-i18n` 通过（预设标签为产品专名，同既有预设）；`build:artifacts` 与随后 `build:check` 通过。渲染层差异仅为既有供应商下拉新增一个选项行，未单独截图；如需可视验收可在运行中的客户端打开「模型接入 → API 接入 → 新建连接」查看。合并上游时核对预设数组与 onChange 填充逻辑；上游提供等价本地网关预设时评估去重。

## 2026-11-20 · Codex 订阅未知模型获得协议推理档位

- `packages/hemi/model-access/src/protocol-reasoning.ts` 的 `PROTOCOL_REASONING_DEFAULTS` 增加 `openai-codex-responses`（`off` 映射 `none`，`minimal`–`max` 同名，默认请求档位 `medium`），且 `withProtocolReasoning` 在路由未声明 `api` 时改用 `sharedRouteApi`——从安装目录各型号一致的协议推导，与 `resolveRouteModels` 的路由协议推导同源。为此 `packages/llm/llm-pi-ai/src/catalog.ts` 将 `sharedCatalogApi` 的路由级包装导出为 `sharedRouteApi`（含 fork 注释），并把这些协议归入同一档位 wire 族：`EFFORT_WIRE_FAMILIES` 增加 `openai-codex-responses → openai-efforts`。
- 背景：Codex 订阅把勾选模型以裸 id 写入 `llm-pi-ai` 路由，不声明协议、不带能力字段；能力完全靠安装目录按 id 继承。目录尚未收录的新模型（`gpt-6.2-sol`／`gpt-6.2-astra`，见 2026-11-18 客户端版本条目）此前被解析为非推理模型——模型可选可用，但模型旁的推理档位选择器不渲染。协议兜底原本也救不了：兜底表没有 codex 协议，且装饰器在路由未声明 `api` 时推不出协议。wire 证据：pi-ai 的 codex 传输发送 `reasoning.effort`，值域 `none/minimal/low/medium/high/xhigh/max` 与 Responses、Chat Completions 相同（`OpenAICodexResponsesOptions.reasoningEffort` 及内置目录各型号 `thinkingLevelMap` 拼写），归入 `openai-efforts` 族成立。
- 行为：目录已收录的模型仍走目录精确档位；目录不认识的模型获得协议档位与 `medium` 请求默认，选择器恢复显示。自建网关路由仍不能声明 codex 协议（`supportedProtocols` 不含，`resolveProfiles` 拒绝），codex 协议只经安装目录路由服务；协议默认值继续可由 cordis.yml `reasoningFallbacks` 覆盖。
- 验证：`protocol-reasoning.spec.ts` 新增订阅路由填充用例（未知 id 获协议档位与默认、已收录 id 原样保留、物化模型 api/levels/baseUrl 断言），`catalog.spec.ts` 新增 family 分类断言；两规格 109 项通过，model-access 全包与 llm-pi-ai 全包测试通过；`build:artifacts` 与随后 `build:check` 通过；`test:docs` 通过。合并上游时核对：上游 pi-ai 目录收录这两个模型后，兜底不再命中（base 命中走目录精确档位），本条机制保留为下一批新模型的通用路径；上游改动 `EFFORT_WIRE_FAMILIES` 或 `sharedCatalogApi` 结构时对照本条。

## 2026-11-25 · GLM Coding Plan 未知模型获得协议推理档位

- `packages/hemi/model-access/src/bigmodel/index.ts` 新增纯函数 `bigModelCatalog`（型号解析从适配器闭包迁入）：所选 ID 不在 Coding Plan 自带目录时，先经 `withProtocolReasoning` 再 `resolveProfiles`，即沿用 `PROTOCOL_REASONING_DEFAULTS`／cordis.yml `reasoningFallbacks` 的 `anthropic-messages` 档位（low／medium／high／xhigh／max，请求默认 `high`，自适应思考）；目录已收录的型号保持原样。解析出的请求默认档位并入发布 profile 的 `configuredReasoningEfforts`，与 VVCode 适配器一致；`mountBigModel` 为此新增 `reasoningDefaults` 入参，`src/index.ts` 传入 `config.reasoningFallbacks`。
- 背景：GLM Coding Plan 的型号解析在适配器闭包内直接调用 `resolveProfiles`，不经过 `llm-pi-ai/provider-profiles` waterfall，2026-11-20 的协议兜底未覆盖这条路由。线上目录新广播的 `GLM-5.4` 因此被解析为非推理模型（`reasoning: false`），模型旁的推理档位选择器不渲染，输入类型也只剩默认的 text。
- 行为：目录未收录的所选 ID 获得与 API 接入、Codex、VVCode 路由相同的协议档位与请求默认，选择器恢复显示。请求体为 `thinking: {type: "adaptive"}` 加 `output_config.effort`（legacy transport 只改写 `type: "enabled"`，不触及该形态）；实测 GLM-5.4 国区 Coding Plan 接受 low／medium／high／xhigh／max 五档。输入类型仍需在模型选项里手动勾选。
- 验证：`bigmodel-catalog.spec.ts` 新增 3 项（未选择时自带型号原样发布、新 ID 获协议档位与 `high` 默认且同路由已收录型号不变、`reasoningFallbacks` 配置优先于内置表）；`bigmodel-request.spec.ts` 新增 1 项，经 legacy provider 的 `streamSimple` 截取请求体，断言 low／medium／max 发出 adaptive 与对应 effort。model-access 全包 375 项通过；`typecheck` 5 项、`build` 11 项通过；变更文件 `oxlint`、`verify-translation-pairing`、`test:docs` 通过。真实链路：`LlmRuntime`、GLM 适配器与真实签名传输组合下，GLM-5.4 按默认（high）及五档各发一条请求，全部正常返回；隔离 `DSH_HOME` 的开发版桌面里，GLM-5.4 的推理等级菜单列出五档、默认 High，Low 档发送一条消息正常返回。
- 合并上游时核对：本条不涉及上游文件。legacy 目录或上游 pi-ai 目录收录新 GLM 型号后，该型号走目录精确档位，本条机制保留给下一批新型号。

## 2026-11-26 · GLM Coding Plan 改用 Z.ai 中国区登录

- `packages/hemi/model-access/legacy/bigmodel/bigmodel-coding-auth.mjs` 的新授权向 `/api/v1/oauth/cli/init` 发送 `provider: "zai_cn"`，原样使用服务端返回的 `authorize_url`（`https://zchat.z.ai/api/oauth/authorize`，`redirect_uri` 必须且只能是官方回调 `https://zcode.z.ai/api/v1/oauth/cli/callback/zai_cn`），不再改写成桌面中转页；授权期限按同一响应的 `server_time` 计算。轮询到 `ready` 后要求 `user.user_id`、`zai.access_token` 和完整的 `bigmodel` 关联块（`customer_id`、`access_token`），只用关联的 BigModel JWT 定位项目并签发项目令牌，缺少关联时在签发前停止。`src/index.ts` 的授权链接主机白名单同步改为 `zchat.z.ai`。升级说明见 [glm-coding-plan-login](docs/upgrade-guide/v0.2.3-alpha.2/glm-coding-plan-login/guide.md)。
- 背景：ZCode 4.0.0 把国内默认登录切到 `zai_cn`，由 Z.ai 中国区账号关联 BigModel，同时保留旧 `bigmodel` 登录兼容；对照项目 zcode-api 于 2026-11-14 和 11-22 跟进。Hemi 的旧入口当时仍能初始化，但与官方默认入口不一致。
- 行为：新授权打开 Z.ai 中国区登录页，账号须已关联套餐所属的 BigModel 账号；已有 GLM 授权、项目令牌续签和型号选择不变，不要求重新登录。新增的拒绝路径抛出 `LlmError`（`AUTH`）和受控消息，不含上游正文或凭据。请求签名、路由和计费未改。
- 验证：`bigmodel-login.spec.ts` 新增 12 项（`zai_cn` 初始化与轮询、只把关联 JWT 发往 BigModel、五类不可信授权地址、缺关联或缺 ZCode 身份、服务端时钟下已过期、取消后到达的 `ready`、旧格式凭据续签后登录引用不变）；`hemi-model-access.e2e.ts` 新增真实 Loader 回放，核对授权链接先于令牌签发发布，合成上游夹具同步为 `zai_cn`。model-access 全包 252 项通过；合并两批改动后的工作区上 384 项单测、`build` 11 项、`doc-sync` 43 项通过，变更文件 `oxlint` 通过。真实链路：官方初始化返回 HTTP 200 且授权地址被接受；开发版桌面用真实账号完成授权并成功调用 GLM-5.4。未改动账号的型号选择。
- 合并上游时核对：本条不涉及上游文件。官方调整 `zai_cn` 的授权站、回调地址或 `ready` 响应字段时对照本条；旧 `bigmodel` 登录停用后，已存授权仍靠 `refresh` 里的账号授权续签，该授权失效时按本条重新授权。

## 2026-12-16 · 完成的 Desktop 引导不再因新会话重现

- `packages/hemi/model-settings-ui` 的 `hemi-desktop-welcome` 步骤在注册闭包内持有完成标记（`createSnapshotStore`），`acknowledge` 与 `reload` 得知 Host 已记录完成时发布它；组件每次挂载读取标记，已记录就让出且不渲染，每次挂载只让出一次。
- 背景：引导步骤原先只在注册时读取一次持久化完成标记。上游 `settings.onboarding` 协调器把步骤完成记录放在内存状态里，并在主会话离开空白态时清空；步骤只要被挂载就渲染整页。新安装后的首次运行里，「进入工作区 → 发送首条消息 → 新建会话」会再次全屏显示引导，重启后症状才消失。
- 行为：引导只在完成标记未记录时显示。注册时读到已完成或已关闭时仍不注册该步骤；加载与保存失败的既有重试路径不变。没有新增上游扩展或持久化字段。
- 验证：`desktop-welcome.client.spec.ts` 新增 3 项（挂载时已记录、挂载后被记录、重试读到已关闭），其中前两项在未修复源码上失败；[Desktop 首启回放](apps/web/tests/hemi-desktop-startup.e2e.ts)新增同一真实组合场景，修复前失败、修复后通过并重复 5 次稳定。
- 合并上游时核对：协调器挂载步骤的时机与步骤自行判定就绪的约定；上游提供等价的步骤级持久完成状态后移除本地标记。

## 2026-12-16 · 预装 dsh-mnemon 升级到 0.5.70 以兼容当前 Cordis

- `apps/cli/package.json` 把固定的 `dsh-mnemon` 从 0.5.45 升到发布当日的最新版 0.5.70（含修复的首个版本为 0.5.48，卫星包自 0.5.69 起未变）。新版不再把 React 18 拖入运行时，依赖闭包统一到 React 19。`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 按原版 dsh-pocket 的先例豁免该精确版本，否则发布时长窗口会拒绝安装。
- 背景：内置的 Cordis 4.2 把根上下文改为 Symbol 键（`ctx[Context.root]`），字符串属性 `ctx.root` 在代理上抛出 `cannot get property "root" without inject`。0.5.45 的 `apply()` 首句即 `ctx.root ?? ctx`，核心条目激活失败，全部 source 与 strategy 子条目停在 `pending`。安装闭包优先于 profile 本地副本，用户 profile 里自行安装的 0.5.47 同样早于修复且被遮蔽，重新启用只会得到 `operation-error`。
- 行为：预装 dsh-mnemon 的启用条目全部到达 `active`；插件卡片标题随上游 `locale/zh.json` 由「可组合记忆 (dsh-mnemon)」改为「DSH Mnemon」，描述不变。
- 验证：[预装插件回放](apps/web/tests/hemi-preinstalled-plugins.e2e.ts)新增「dsh-mnemon 及卫星条目须为 `active`」断言，在 0.5.45 上以 `failed` 与上述诊断失败、在 0.5.70 上通过；同文件修正过时的 `updatable` 断言。`apps/desktop/tests/project-manager.spec.ts` 的预装版本改为读取 CLI 清单，清单缺项时显式报错。`pnpm install --frozen-lockfile`、包依赖校验、类型检查与定向 lint 通过。
- 一并修正的测试设施：`apps/web/tests/scaffold.ts` 的进程 overlay 文件跟随被测 profile 目录（原先固定写到 `profiles/scaffold`，使用 `profile.name = 'desktop'` 的场景启动即 `ENOENT`）；`apps/web/tests/support.ts` 的 `connectFreshWorkspace` 与 `connectFreshWorkspaceZh` 兼容「添加工作区」先弹菜单的 Desktop 组合，移除 Browser 场景里为此手工建目录的变通。`hemi-feedback-visibility.e2e.ts` 因此首次能够启动并通过。
- 合并上游时核对：上游 dsh-mnemon 的 `engines.dsh` 与 peer 范围、卫星包版本闭包、插件卡片文案快照；工作区选择器「添加工作区」的菜单结构变化时同步上述 helper。

## 2026-12-17 · 预装 dsh-pocket 升级到 2.13.4 并更新对应源码归档

- `apps/cli/package.json` 把固定的 `dsh-pocket` 从 2.13.0 升到最新版 2.13.4。`apps/cli/third-party/dsh-pocket/` 的 `source.tar.gz` 换成上游提交 `28b910e` 的完整归档（npm 元数据的 `gitHead` 与上游 `v2.13.4` 标签指向同一提交），`upstream.json` 同步记录版本、提交、字节数、sha256 与 npm 完整性值；归档内 `LICENSE` 与现有文件逐字节相同。新版去掉了 `qrcode-terminal` 依赖，其余依赖与 bundle 声明不变。
- 背景：运行时准备要求已安装的 dsh-pocket 版本与随包 GPL 源码归档记录的版本完全相等（`stageHemiDesktopPluginSources`），只升版本号会让打包失败。
- 决定：预装包继续精确固定版本，不改为版本范围。`desktop-plugins.spec.ts` 要求每个预装包都是精确版本；桌面打包按清单重新解析，版本范围会让安装包带上未经本仓库测试的版本，dsh-pocket 还会因上游新补丁与源码归档失配。
- 验证：`desktop-plugins.spec.ts` 与 `project-manager.spec.ts` 通过，前者夹具的 Pocket 版本改为读取归档记录；`hemi-preinstalled-plugins.e2e.ts` 两项通过，卡片文案快照未变；`pnpm install --frozen-lockfile`、`verify-third-party-notices`、类型检查与定向 lint 通过。`pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 豁免 `dsh-pocket@2.13.4` 与 `dsh-mnemon@0.5.70` 两个精确版本（pnpm 11 内置 24 小时发布时长窗口）。
- 合并上游时核对：升级 dsh-pocket 时须同时替换源码归档与 `upstream.json`，并核对 npm 完整性值与 lockfile 一致。
