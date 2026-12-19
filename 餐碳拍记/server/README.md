# 识别代理 · 手把手接入指南

这个服务是「碳食记」App 与 DeepSeek 之间的传话筒：**App 把照片发给它，它拿着你的 API Key 去问 DeepSeek，再把结果转成 App 认识的格式**。API Key 只存在于这个服务里——App 打在用户手机上，包内任何字符串都能被反编译扒出来，所以 Key 绝不能放进 App。

**接入后得到的效果**：拍照 → 自动识别出食材和预估克重 → 你在分析页确认修正 → 保存。识别结果和照片依然只存手机本机。

---

## 第一步：拿 DeepSeek API Key（约 5 分钟）

1. 打开 DeepSeek 开放平台 <https://platform.deepseek.com>，注册登录；
2. 左侧「API Keys」→ 创建 API Key，**复制保存好**（只完整显示一次）；
3. 左侧「充值」先充 10 元——识别一张图的成本不到 4 厘钱（详见文末费用），10 元够个人用好几年。

## 第二步：部署代理（三选一）

### 方式 A：Vercel（推荐，不用买服务器，5 分钟）

1. 把本目录（`server/`）里的文件传到 GitHub：在 GitHub 网页新建一个仓库，用「Upload files」把 `core.mjs`、`index.mjs`、`api/recognize.js`、`package.json` 四个文件直接拖上传（`index.mjs` 可不传，Vercel 用不到）；
2. 打开 <https://vercel.com>，用 GitHub 账号登录 → **Add New → Project** → 导入刚建的仓库；
3. **Root Directory 选 `server`**（如果仓库里就是这些文件、没有外层目录则跳过这步）；
4. 展开 **Environment Variables**，添加一条：
   - Name：`DEEPSEEK_API_KEY`，Value：你的 Key；
5. 点 **Deploy**，等约 1 分钟，得到域名 `https://xxx.vercel.app`；
6. **记下你的识别地址**：`https://xxx.vercel.app/api/recognize`。

> 以后改了代码要重新部署：Vercel 项目页 → Deployments → Redeploy。

### 方式 B：自己的云服务器（Docker，适合已有服务器的人）

```bash
cd server
cp .env.example .env        # 编辑 .env，填入 DEEPSEEK_API_KEY
docker build -t carbon-proxy .
docker run -d --restart=always -p 8080:8080 --env-file .env carbon-proxy
```

然后给服务器套一个 HTTPS（App 只认 https，没有证书会连不上），最简单是用 Caddy 反代（自动签证书）：

```bash
# /etc/caddy/Caddyfile
你的域名 {
    reverse_proxy 127.0.0.1:8080
}
```

识别地址即 `https://你的域名/recognize`。

### 方式 C：本地临时验证（只能电脑上测，手机 App 连不上）

```bash
cd server
export DEEPSEEK_API_KEY=sk-你的Key
node index.mjs        # 或 npm start
```

App 端只支持 https 地址，本地的 `http://` 连不上，所以这个方式只用来验证流程。

## 第三步：验证代理是通的

电脑终端里跑（任选其一转 base64）：

```bash
# Mac
IMG=$(base64 -i photo.jpg | tr -d '\n')
# Linux
IMG=$(base64 -w0 photo.jpg)

curl -X POST https://你的域名/recognize \
  -H 'Content-Type: application/json' \
  -d "{\"image\":\"$IMG\",\"mime\":\"image/jpeg\"}"
```

看到类似返回就成功了：

```json
{"items":[{"name":"米饭","grams":150,"confidence":0.92},{"name":"西兰花","grams":80}]}
```

> Vercel 部署的话路径是 `/api/recognize`，其余部署是 `/recognize`。

## 第四步：接进 App

1. 打开工程根目录的 `.env.local`，加一行（地址换成你的）：

   ```
   VITE_FOOD_RECOGNITION_URL=https://xxx.vercel.app/api/recognize
   ```

2. 重新构建（环境变量只在构建时读取）：

   ```bash
   npm run build:client     # 只出 APK 产物；要两个产物都用 npm run build
   ```

3. 装机验证：拍照后分析页会出现「AI 正在识别食材…」，随后候选食材带克重进入列表，改一改克重、保存到日历。

## 排错表

| 现象 | 原因与处理 |
| --- | --- |
| 返回 `代理未配置 DEEPSEEK_API_KEY` | 环境变量没配或改完后没 Redeploy（Vercel） |
| 返回 `DeepSeek 返回错误：401` | Key 复制错了，去平台重新创建 |
| 返回 `DeepSeek 返回错误：model ... not exist` 之类 404 | 模型 ID 变了。去 DeepSeek 官方文档确认当前视觉模型 ID，改服务端 `DEEPSEEK_MODEL` 环境变量（App 不用动） |
| 返回 `429` | 触发限流或余额不足；等一分钟再试，或去平台看用量 |
| 返回 `识别结果为空` | 照片不清晰 / 不像食物，按 App 内的拍摄指引重拍 |
| App 里始终没有"识别中"，直接进入手动添加 | `.env.local` 没生效：确认地址拼写、**必须重新 build**、地址别漏 `/recognize` |
| 一直转圈后提示服务不可用 | 代理 15 秒上限内没响应，重试；持续如此换离用户更近的部署区域 |

## 费用与用量

DeepSeek 多模态按 token 计费：一张图最多 384 token，输入 1 元/百万 token——**一张图约 0.0004 元**，一天三顿约 1 分钱。用量在平台「用量」页实时查看。

## 安全约定（重要）

- **Key 只放在服务端环境变量**（Vercel 的环境变量 / 服务器的 `.env`），不要写进任何提交到 git 的文件，更不要写进 App 工程；
- 代理地址本身是公开的，服务内置了每 IP 每分钟 20 次的限流防刷；如果发现异常用量，去 Vercel/平台把服务先停掉；
- 换 Key：平台作废旧 Key、建新 Key → 更新服务端环境变量 → 重新部署，App 零改动。

## 文件说明

| 文件 | 作用 |
| --- | --- |
| `core.mjs` | 核心逻辑：拼 DeepSeek 请求、解析模型输出（自带容错） |
| `index.mjs` | 自托管服务器入口（node index.mjs） |
| `api/recognize.js` | Vercel Serverless 入口 |
| `.env.example` | 环境变量模板（复制为 `.env` 后填 Key） |
| `Dockerfile` | 自托管 Docker 镜像 |
