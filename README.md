# 云端叠叠屋

面向 TapTap 平台的休闲小游戏：带翅膀的小屋左右飞行，点击落下、叠楼，重叠部分保留宽度，连续三次完美对齐可扩建。只在本机记录最高层数和声音偏好，不联网、无广告、无内购。

完整计划、盲测口径与发布边界见 [开发计划.md](开发计划.md)。

## 目录

| 路径 | 内容 |
| --- | --- |
| `game/` | 原型源码：`index.html`、`style.css`、`game.js`、`rules.js` 及 5 个本地 SVG 素材 |
| `cloud-house.zip` | 离线自测候选包（解压后首层即 `index.html`） |
| `cloud-house-h5.zip` | TapTap H5 上传包：根目录仅一个 `cloud-house/` 文件夹，入口 `cloud-house/index.html` |
| `selftest-qr.png` | TapTap 自测二维码，手机 TapTap App 扫码进入开发版本 |
| `开发计划.md` | 玩法、首轮迭代、盲测记录表与平台发布边界 |

## 本地试玩

双击 `game/index.html` 即可，不需要网络、npm 或账号。点击画面、点「点击落下」或按空格落下，`Esc` 暂停。

## 重新打包

在项目根目录用 PowerShell 运行：

```powershell
Compress-Archive -Path .\game\* -DestinationPath .\cloud-house.zip -Force
```

解压后首层直接有 `index.html`，游戏以外的记录不放入包体。ZIP 是自测候选包，不是已审核版本，上传前需复查 TapTap H5 适配文档并在平台实际环境中验证。

## 上传 TapTap 自测（H5）

平台要求 ZIP 根目录只有一个游戏文件夹，入口在下一级：

```powershell
# 1) 把 game/ 内容放进 cloud-house/ 再压缩（条目用正斜杠）
# 2) 上传并绑定主包位
taptap-cli upload-h5-package .\cloud-house-h5.zip --app-id 1177699 --dev-id 588812 --yes
taptap-cli test-qr-code --dev-id 588812 --app-id 1177699 --data '{"package_id":874237}' -o selftest-qr.png
```

`cloud-house.zip`（根目录直接放 index.html）会被平台拒绝，仅用于本地双击试玩。开发者中心：<https://developer.taptap.cn/v3/588812/app/1177699/store/update>

## 许可

本项目以 [MIT License](LICENSE) 开源。图标素材来自 lucide，许可见 `game/lucide-LICENSE.txt`。
