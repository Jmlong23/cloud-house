# 敲钟吧！CEO — 手机横屏试玩版

> **从雨天旧铺，到上市钟声。**  
> 手机横屏 · 第一人称 3D · 白天营业的门店经营试玩版

这是《敲钟吧！CEO》的首个可玩垂直切片：你是「旧物时光铺」的创始人，也是店里唯一的店员。白天亲手收银、做热饮、翻新旧收音机、装配自研的「晴空 01」、给直播订单打包发货、整理货架、拖干雨水；每天 18:00 打烊后，在老板的小本子里用金币投资研发、设备和明天。

完整玩法与后续规划见上一级的 [《敲钟吧！CEO》游戏方案](../敲钟吧CEO-游戏方案.md)。

## 画面预览（844×390 手机横屏）

| 雨天旧铺 · 第一人称营业 | 收银台 · 现金找零 |
| --- | --- |
| ![进店首屏](docs/screenshots/shop.png) | ![现金找零](docs/screenshots/checkout.png) |

| 老板的小本子 · 研发与激励视频 | 三营业日试玩结算 |
| --- | --- |
| ![老板的小本子](docs/screenshots/notebook.png) | ![试玩完成](docs/screenshots/complete.png) |

欢迎页见 [welcome.png](docs/screenshots/welcome.png)。

## 技术栈

- **Vite 7 + TypeScript 5**
- **Three.js 0.149**：第一人称 3D 店铺、全部模型/材质/画面由代码程序化生成，无外部图片、字体、CDN 或音频文件。
- **XState 5**：顶层流程状态机（`title → playing → paused / checkout / settlement / notebook / ad / complete / confirm`），界面切换只由状态机事件驱动。
- **WebAudio**：雨声、门铃、扫码、硬币、收银机、成功/升级提示音与午后电台和弦。
- **Vitest**：领域规则与状态机单元测试。
- **Playwright Core**：真实 Chrome 手机横屏全流程回归测试与截图验证。

## 本地运行

```powershell
cd bellceo
pnpm install
pnpm dev                 # http://127.0.0.1:5173
```

生产构建与本地预览：

```powershell
pnpm build               # tsc --noEmit && vite build，输出到 dist/
pnpm preview             # http://127.0.0.1:4173
```

> 运行 `pnpm build` 不需要联网；`dist/` 里的内容可以整体放到任意静态服务器 / TapTap H5 包的内层文件夹。

## 已实现的试玩内容

- **第一人称 3D 雨昼旧铺**：收银台、热饮吧台、返修/装配台、陈列货架、后仓备货、直播打包角、门口雨水与拖把。
- **横屏触控**：左下虚拟摇杆移动；左半屏空白处拖动转视角；准星对准发光标识后，右侧出现情境动作按钮；桌面可用 WASD + 鼠标 + E/F/Q。
- **第 1 天 · 教学营业日**：林姨的热姜茶、现金 20 找 8、小川买电池、桂花热茶刷卡、拖雨水与整理货架。
- **第 2 天 · 自研与定制**：研发「晴空 01」后可接定制机订单；热美式、旧收音机翻新、短天线、定制机刷卡；打烊后可看一次自愿激励视频 +¥60 的「经营加投」。
- **第 3 天 · 直播打包与试玩结算**：直播订单热敏单、取货装盒、贴面单、放置待发筐；5 位客人 + 全部每日目标；3 天试玩结算，之后可继续自由营业日。
- **经营成长（只用金币，没有角色等级）**：
  - 研发：晴空 01 自研立项 ¥120；
  - 设备：快热饮炉 ¥140（热饮耗时 -35%）；
  - 直播：补光灯 ¥160（需要先有自研产品；直播订单 ¥99 → ¥129、每单粉丝 +3 → +5，场景出现环形灯）；
  - 店铺：防滑地垫 ¥50（不再出现门口积水）。
- **收银真实手感**：点商品卡片翻面 → 扫码 → 刷卡或现金找零；钱箱按 50/20/10/5/1 面额点选，托盘显示“托盘已放 / 应找”；欠款/多放会提示。
- **每日目标与打烊小票**：接待客人、完成店务、营业额；达成比例发奖金；准确率、直播订单数、接待数。未达成不会扣掉已赚的钱。
- **自动存档**：营业中每 2.2 秒及关键操作后保存 localStorage；刷新后恢复到当前营业日、现金、图纸、设备、粉丝、库存与玩家位置/朝向。
- **本地演示广告**：普通浏览器无 TapTap 广告能力时，显示明确标注的“本地预览 · 演示广告”3 秒占位；正式包会自动检测 `window.tap` 并改走 TapTap H5 激励视频。
- **竖屏预览兜底**：虽然本版主要按手机横屏设计并优化，竖屏时也能完整显示和使用，便于在桌面内置浏览器预览；后续再按主方案补齐竖屏专属布局打磨。

## 操作

| 操作 | 手机横屏 | 桌面 |
| --- | --- | --- |
| 行走 | 左下虚拟摇杆 | W A S D |
| 转视角 | 左半屏空白处拖动 | 鼠标拖动 / 方向键 |
| 主 / 次 / 辅助动作 | 右侧情境按钮 | E / F / Q |
| 暂停与设置 | 右上角 ≡ | Esc |
| 收银、找零、翻面 | 点按弹层中的卡片、面额、按钮 | 同左 |

## 目录结构

```text
bellceo/
├─ index.html                   Vite 入口（只保留必要 DOM 节点）
├─ src/
│  ├─ main.ts                   启动入口
│  ├─ styles.css                手机横屏优先的界面样式（含竖屏/窄屏兜底）
│  ├─ domain/                   ★ 纯领域层（不依赖 DOM / Three / XState）
│  │  ├─ types.ts               全部 GameData、订单、工位、结算、状态类型
│  │  ├─ content.ts             商品、顾客外观、投资、3 个试玩营业日 + 自由营业日程
│  │  ├─ engine.ts              到店/排班/收银/打烊/购买投资/广告加投规则
│  │  ├─ machine.ts             XState v5 顶层流程状态机
│  │  └─ persistence.ts         存档版本校验、合并与读写
│  ├─ services/
│  │  ├─ audio.ts               WebAudio 音效与雨声/背景和弦
│  │  └─ ads.ts                 TapTap H5 激励视频适配（无可玩广告时由 App 降级）
│  ├─ world/
│  │  └─ World.ts               Three.js 场景、第一人称相机、碰撞、手部工具、顾客模型
│  └─ app/
│     ├─ App.ts                 控制器：订阅状态机、游戏循环、输入、场景同步
│     └─ templates.ts           浮层模板（欢迎页 / 收银 POS / 小票 / 小本子 / 暂停 / 广告 / 结算）
├─ tests/
│  ├─ engine.test.ts            12 条领域规则测试
│  ├─ machine.test.ts           7 条 XState 流程测试
│  ├─ e2e-playthrough.mjs       Playwright 3 天全流程真实点击回归
│  ├─ responsive-smoke.mjs      640×820 / 390×844 / 667×375 / 896×414 布局检查
│  └─ visual-smoke.mjs          欢迎页与进店首屏截图冒烟
├─ test-results/                Playwright 输出（.gitignore 忽略）
├─ dist/                        Vite 构建产物（.gitignore 忽略）
├─ package.json / pnpm-lock.yaml / pnpm-workspace.yaml / tsconfig.json / vite.config.ts
└─ README.md
```

> `World.ts` 是目前唯一保留 `@ts-nocheck` 的程序化场景文件（大量 Three.js 命令式建模，字段较多）；类型契约、经营数据、状态机、存档与测试全部为 TypeScript。后续新增玩法优先放领域层与数据驱动内容，不把规则塞进渲染代码。

## 测试

```powershell
# 单元测试：引擎规则 + XState 状态机
pnpm test

# 全量构建（含 tsc --noEmit）
pnpm build
```

端到端测试需要一个静态服务器提供 `dist/`，默认地址 `http://127.0.0.1:8767`（或作为第一个参数传入 URL）：

```powershell
# 在 bellceo 目录开一个终端
python -m http.server 8767 --bind 127.0.0.1 --directory dist

# 另开终端
pnpm test:e2e        # 约 60 秒：实际点击完成 3 个营业日、广告、研发、设备、结算、继续营业、刷新恢复
pnpm test:smoke      # 响应式布局 + 首屏截图
```

最近一次回归结果：**单元测试 19/19 通过；全流程 E2E 全部通过**；关键截图保存在 `test-results/`（被 gitignore 忽略，不随仓库跟踪）。

## TapTap H5 广告接入说明

当前流程：
- `src/services/ads.ts` 检测 `window.tap.createRewardedVideoAd`；在 TapTap H5 客户端内会创建激励视频实例并监听 `onClose` / `onError`。
- **只有完整观看、`onClose` 收到 `isEnded === true` 才结算奖励**（`claimAdReward`）。
- 广告入口只在**第 2 个营业日之后的打烊小本子**里出现，每个营业日最多领取一次；第 1 天不展示；不做 Banner / 插屏 / 自动弹广告。
- 本地普通浏览器没有 TapTap SDK 时，使用明确标示的本地 3 秒演示广告；它不是真实广告、不会产生平台收益。正式上 TapTap 前需在开发者中心完善财务主体信息、开通 H5 小游戏广告能力，并用测试广告位验证关闭、加载失败、无填充的兜底；审核通过后再启用正式广告。

参考官方文档：
- [广告变现（H5 仅支持激励视频）](https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/ad/ad/)
- [激励视频广告接入与 `onClose` 发奖示例](https://developer.taptap.cn/minigameapidoc/dev/tutorial/open-capabilities/ad/rewarded-video-ad/)
- [小游戏广告审核规范](https://developer.taptap.cn/minigameapidoc/tap-operation/operation-standards/minigame-ad-policy/)

## 当前边界与下一步

- 本版是**试玩垂直切片**：3 个有目标与故事的营业日 + 自由营业循环，不是完整 14 天上市章节。
- 尚未接入正式 TapTap 广告后台与线上包发布；`dist/` 可直接作为 H5 静态站点上传自测。
- 竖屏是“可玩预览”级别，不是最终竖屏专项打磨；正式移动端主要支持横屏。
- 下一步按主方案推进：员工（小川/阿禾）、更多自研产品线与工厂直供货、14 天主线与上市敲钟结局、正式 TapTap 激励视频联调。
