# 餐碳拍记 · 餐食碳排放记录

拍下每一餐，估算它的**全生命周期碳排放**，并按日历回顾每一天的饮食碳足迹。
餐食照片与数据**只保存在本机**（IndexedDB）；账号只用于标记「这餐是谁记录的」，
手机号登录为可选项，不登录也能完整使用。

## 功能与页面

| 页面 | 路径 | 做什么 |
| --- | --- | --- |
| 今天 | `/` | 今日碳排放总览、今日餐食时间线、「拍一顿」入口 |
| 拍一顿 | `/capture` | 拍照 / 相册选图前的拍摄指引（俯拍角度、光线、背景），照片仅存本机 |
| 这餐吃了什么 | `/meal/new` | 食材与克重确认、实时碳排放合计、保存到日历 |
| 餐食详情 | `/meal/:id` | 照片、食材明细（克重 × 因子）、合计、删除 |
| 饮食日历 | `/calendar` | 月历贴图：每天一格贴当天照片与当日 kg CO₂e |
| 当日详情 | `/day/:date` | 某一天的全部餐食与当日合计 |
| 碳排统计 | `/stats` | 近 7 / 30 天汇总、每日趋势柱状图、食材排放 Top 5 |
| 登录 | `/auth` | 手机号登录（密码 / 验证码双模式，验证码即自动建号）+ 用户协议 / 隐私政策 |

## 账号与数据边界

- **登录是可选提示，不是门槛**：保存第一餐时弹一次「登录后保存这餐」，
  选「先记在本机」直接保存，之后不再打扰；选「去登录」则保存的餐食记录归属该账号。
- **手机号双模式**：密码登录（`signInWithPassword`）+ 验证码登录（`signInWithOtp` / `verifyOtp`），
  未注册手机号用验证码即自动建号，建号后引导设置密码 + 昵称（`src/app/pages/LoginPage.tsx`）。
- **数据边界**：手机号 / 昵称 / 登录时间由平台后端记录；餐食照片、食材明细与碳排放记录
  **仍然只存本机**，不随账号上云。账号与识别服务是仅有的两处网络出口（隐私政策见 `/auth/privacy`）。
- 平台后端能力声明：`capability.json` 的 `supabase: true`、`appAuth: true`（无管理后台，`admin` 为 `false`）。

## 数据与计算口径

- **排放因子库**：[`src/shared/data/food-factors.ts`](./src/shared/data/food-factors.ts)，
  每 kg 食材的全生命周期 CO₂e（生产、加工、运输、零售到烹饪损耗的综合值），
  取值综合自公开研究（Poore & Nemecek 2018、Our World in Data 等）。
  **研究员可直接改这个文件校准因子**，全应用（小计 / 日汇总 / 周月统计）随之生效。
- **计算公式**：食材排放 = 克重 ÷ 1000 × 因子；一餐 = 各食材之和；一日 = 各餐之和。
- **本地存储**：餐食记录与照片压缩图（全图长边 1024 / 缩略图 256）存 IndexedDB，
  拍照后未保存的图片以草稿形式暂存；草稿连食材明细与餐别一起写回，刷新、去登录再回来都不丢。

## AI 识图接入（可选）

App 默认走「食材库手动确认」，完整可用。要开启拍照自动识别，需要部署一个**识别代理**
（DeepSeek 的 API Key 不能放进 App——打在用户手机里会被反编译提取，代理就是帮你看守 Key 的传话筒）：

- 代理代码与**手把手接入教程**（DeepSeek 拿 Key → Vercel 5 分钟部署 → 填地址 → 重新构建 → 真机验证，
  含排错表与费用说明）都在 [`server/README.md`](./server/README.md)；
- 接入后：拍照 → 自动识别食材与预估克重 → 分析页确认修正 → 保存，识别结果仍只存本机；
- 代理也可换成百度菜品识别等其他服务，只要按同一契约返回 `{items:[{name, grams}]}` 即可，
  App 侧零改动（契约见 [`src/shared/lib/recognition.ts`](./src/shared/lib/recognition.ts)）。

## 外接其它应用（QQ 音乐等）

经连接器「通用原子能力」（`ic_atomic_472`，`capability.json` 的 `includes.connectors` 已登记）调用设备侧
原子能力，桥接封装在 [`src/shared/lib/atomic-abilities.ts`](./src/shared/lib/atomic-abilities.ts)：

- **检测安装** `checkAppInstalled(appName)`、**按名打开** `openAppByName(appName)`、
  **按包名打开** `openAppByPackage(pkg)`、**浏览器开网页** `openUrlInBrowser(url)`；
- 返回形状没有契约，解析按「布尔字段优先 → content 文本判断」两级容错，失败折成用户可读文案、不透传服务端原文；
- **当前用法**：餐食详情页「去 QQ 音乐」——检测到已安装就打开（按名失败时用包名 `com.tencent.qqmusic` 兜底），
  未安装则提示。只能在 APK 真机内跑（`window.mcp` 由壳注入，浏览器预览会提示在 App 内使用）；
- **边界**：这条路径只能把用户带到目标 App 里，**不能指定播放某首歌**。要点播指定歌曲只有两条路——
  URL Scheme 深链（壳只放行 http/https、且 QQ 音乐无公开 scheme 文档，不稳定）或腾讯音乐开放平台合作
  （需企业资质与审核）。Amoo（系统智能体）调度同样不可行：QQ 音乐不在其协议接入名单内。

## 识别成功后的奖励音乐

识别成功时自动播放一段轻快的木吉他纯音乐（平台生成的本地资源，`src/assets/audio/meal-music.mp3`，
无版权风险、不依赖外部服务）。播放管理在 [`src/shared/lib/meal-music.ts`](./src/shared/lib/meal-music.ts)：

- **自动播放的门槛与解法**：WebView 要求音频必须源于用户手势，而「识别完成」是异步回调。
  所以在用户点「识别餐食」的手势瞬间先播一段静音再立刻暂停，把自动播放权限解锁掉，识别完成再真正播放；
- **拦截兜底**：仍被系统拦截时，分析页原位显示「播放音乐」按钮，用户点一下即可；
- **可随时停止**：播放中该按钮变为「停止音乐」；离开分析页（保存成功 / 返回）自动停止，不会留在后台响；
- **只播一次**：每次识别成功播放一遍，播完即止，不循环。

## 快速开始

```bash
npm install
npm run dev        # App UI（浏览器预览；原生能力走 mock，真机预览才有相机）
npm run typecheck  # 类型门禁（构建不含类型检查，两条都要跑）
npm run build      # 产物：dist/client/（壳侧 bundle 内容）
npm run build:client  # 只交付 APK 时用：只出 dist/client/，跳过 Admin
```

> 本工程**没有管理后台**（无 `admin.html` / `src/admin/` / `vite.config.admin.ts`）。
> 平台后端只用于手机号登录（`capability.json`：`supabase` / `appAuth` 为 `true`，其余三个字段为 `false`）。

## 壳侧信息（`capsule/`）

- `permissions: ["camera", "album"]` —— 拍照（`chooseImage` sourceType=camera）与相册选图（sourceType=album）。
- `orientation: portrait`（应用运行方向的唯一来源，H5 侧不做方向锁定）。
- 应用名「餐碳拍记」同步在 `capsule/manifest.json` 与 `src/shared/config/app.ts` 的 `APP_NAME`。
- 改了原生能力 / 版本 / 图标后必须重新 `npm run build`（详见 [AGENTS.md](./AGENTS.md) §2）。

## 工程铁律（改代码时不要违反）

1. 颜色只写在 `src/shared/styles/tokens.css`，组件里禁止 `#hex` / `rgb(...)` 字面值，不写 `dark:` 变体。
2. 原生能力只通过 `@/shared/bridge` 调用，业务代码不直接 `window.capsule`。
3. 新页面必须挂到 `src/app/App.tsx` 路由表，不在组件里内联定义页面。
4. 资源全部本地化（`src/assets/`），禁止线上 CDN 外链。
5. 提交前 `npm run typecheck && npm run build` 两条都要过。
