# dsh-balance-pill

对话页头部最右侧的余额药丸：显示 DeepSeek Harness 账号余额，点开是「我的使用和余量」面板，含今日消耗、今日 token、两级本地消耗日志与官方价目表。

## 界面位置

- **药丸**：`conversation.session.header.corner`（会话头部最右角）。状态点表示登录/读取状态：绿=已读到余额，灰=未登录，黄=读取中，红=读取失败。
- **面板与日志弹窗**：`shell.overlay`（整帧浮层，不受栏位滚动容器裁剪）。面板从药丸下方展开、右对齐；日志是一层模态，点「查看日志」进入日期列表，点某一天进入当天明细。

## 功能

- **药丸**：显示充值余额（如 `¥5.00`）；未登录显示「登录」；每 60 秒静默刷新一次，页面不可见时暂停。
- **绑定账号卡片**：昵称与账号 ID；右侧「官方充值 ↗」用系统浏览器打开开放平台充值页，不读取、也不保存任何凭据。
- **余额卡片**：充值余额与赠金。
- **今日使用余额**：按本机 0 点起算的估算金额与模型调用次数。
- **今日 Token**：四个桶合计，脚注为「输入 · 缓存 · 输出」。
- **消耗日志**：两级浏览。第一级按天列出日期、调用次数、当天估算金额与 token 总量；第二级按时间倒序列出该天每次调用（模型与输入/缓存/输出 token、折算金额），最多 500 条。显示文件大小、记录条数、天数与上限，并带「清除日志」。
- **收费标准**：逐模型列出官方单价（缓存命中 / 未命中 / 输出，闲时与高峰两档），显示价目来源与更新时间，并可「同步官网价格」。

## 数据从哪来

| 数据 | 来源 |
|---|---|
| 账号、余额、赠金、充值/用量链接 | Host 侧 `ctx.deepseekAccount`（`getState` / `getProfile` / `getBalance`），30 秒缓存 |
| 今日 token 与消耗 | 已提交的 `assistant/message` 会话事件（`data.usage`）；启动时用 `ctx.sessionQuery` 回填当天历史 |
| 逐日汇总 | 载入日志时建立按天索引（字节区间 + 按模型/时段拆分的 token 合计），二级列表只读该天的字节区间 |
| 价目 | 官方文档 `pricing.md`，启动时超过 12 小时则同步，之后每 6 小时检查一次；也可点「同步官网价格」 |
| 文件大小、条数 | 日志文件本身 |

浏览器半侧不直接调用账号 Remote：所有数据走同源接口 `/dsh-balance/api/{summary,log,log/clear,pricing/sync}`，因此不受 Client Remote 命名空间组合方式影响。

## 日志

- 位置：`$DSH_HOME/balance-pill/usage.jsonl`（本机为 `C:\Users\<你>\.dsh\balance-pill\usage.jsonl`）。
- 每行一条已完成调用：`{t,k,s,m,i,cr,cw,o}`（时间、会话 id、事件序号、模型、四个 token 桶）。金额不落盘，读取时按当前价目表折算，改价可回溯。
- 上限默认 200 MB，超出后按行删除最早记录并压缩到约 180 MB。
- 「清除日志」会清空文件并记录 `clearedAt`，早于该时刻的记录不会再被回填写回。

## 计费口径

金额是**估算**：harness 只提供 token 数，不提供计费数据。

价目默认取自 DeepSeek 官方「模型 & 价格」页（元 / 百万 token），同步时直接读取该页的 Markdown 源 `/zh-cn/quick_start/pricing.md`：

| 模型 | 缓存命中（闲时/高峰） | 缓存未命中（闲时/高峰） | 输出（闲时/高峰） |
|---|---|---|---|
| `deepseek-flash` | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| `deepseek-v4-pro` | 0.15 / 0.30 | 4.5 / 9 | 13.5 / 27 |
| `deepseek-pro`（内置别名） | 0.15 / 0.30 | 4.5 / 9 | 13.5 / 27 |

解析按标签匹配，而不是按列位置：模型名取自表头里形如 `deepseek-*` 的单元格，价格行按「缓存命中 / 缓存未命中 / 输出」与「空闲 / 高峰」定位，因此官网新增模型不需要改代码。同步失败会保留上一份价目，并在面板上显示失败原因。

缓存写入按「缓存未命中」价计费；未知模型回退到 `defaultModel` 的价目。高峰时段按官方定义：北京时间周一至周五 9:00–12:00、14:00–18:00（不含法定节假日）。实际扣费以开放平台账单为准。

## 配置

在 profile 的 `cordis.patch.yml` 里给本行加 `config` 即可覆盖，未写的字段沿用默认值：

```yaml
- id: balance-pill
  name: 'dsh-balance-pill'
  config:
    currency: CNY
    capBytes: 209715200
    defaultModel: deepseek-flash
    locale: zh-CN
    syncPrices: true                 # false 则完全不联网，只用内置或已缓存的价目
    peak:
      hours: [[9, 12], [14, 18]]
      days: [1, 2, 3, 4, 5]
      offsetMinutes: 480
      holidays: ['2026-10-01']       # 节假日按闲时计价
    prices:                          # 只覆盖写到的字段，其余沿用默认/同步值
      deepseek-flash:
        peak: { cacheMiss: 2, cacheHit: 0.04, output: 8 }
        idle: { cacheMiss: 1, cacheHit: 0.02, output: 4 }
```

## 开发

```bash
node test/smoke.mjs    # Host 半侧：价目、高峰判定、官方页解析、累加、去重、清空、上限裁剪、路由
```

- `index.js`：Host 半侧（同源接口、账号读取、回填、实时累加、价目同步）。
- `lib/pricing.js`：价目表、高峰/闲时判定与费用折算。
- `lib/official-pricing.js`：抓取并结构化解析官方价格页。
- `lib/store.js`：日志文件、逐天索引与逐天明细。
- `client.js`：浏览器半侧（药丸、面板、两级日志弹窗），`window.__ModuleLoader__.load` 格式，无需构建。

浏览器半侧改动保存后由 HMR 重载；若状态异常，刷新一次页面即可。Host 半侧由 Loader 热更新（改完若未生效，可在插件页关/开一次该插件）。

## 已知限制

- 药丸占用 `conversation.session.header.corner` 这个单坑位，注册优先级为 `-1`，因此在同一位置遮蔽了官方自带的占位控件（它以优先级 `0` 保留，`priority` 更低的注册渲染）。若将来官方在该位置放了真正的控件，需要调高优先级或改用别的坑位。
- 余额依赖账号服务向开放平台查询；登录态失效或网络受限时该请求会失败，此时药丸状态点变红、面板顶部显示失败原因，但今日用量、日志与价目仍来自本机，可正常查看。重新在「设置 → 账号」登录后再刷新即可。
- 面板与日志弹窗从药丸下方展开并按窗口宽度收窄；窗口宽度小于 720px 时卡片改为单列。

## 安装与卸载

- 安装：**插件** → **添加插件** → 选择本目录；或让 agent 用 `plugin_manager` 的 `install_bundle` 指向本目录。
- 卸载：`plugin_manager` 的 `remove_bundle`，目标 `dsh-balance-pill`。日志与价目缓存保留在 `$DSH_HOME/balance-pill/`，可手动删除。
