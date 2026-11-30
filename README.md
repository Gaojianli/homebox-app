# Home Box Android

**简体中文** · [English](README.en.md)

连接自托管 Home Box 的中文 Android 客户端。底部中央的加号提供新增物品、地点和标签三个入口，物品支持搜索、拍照、相册、编辑和删除。

## 首次连接

1. 在 Home Box 网页的个人资料页生成用户 API Key。
2. 填写手机可访问的服务地址和密钥。支持站点根地址、反向代理子路径或完整的 `/api/v1` 地址。
3. 验证后凭据保存在 Android 加密存储中。可以在「设置」更换密钥、切换服务器或断开连接。

## 截图

以下截图使用虚构的版画工作室库存。

| 物品列表 | 物品详情 |
| :---: | :---: |
| <img src="docs/screenshots/items.webp" alt="物品列表，显示示例藏品的缩略图、存放地点和数量" width="310"> | <img src="docs/screenshots/item-details.webp" alt="潮汐丝网版画的详情，包含完整地点路径、标签、描述和图片" width="310"> |

| 展开的地点树 | 点击加号后的新增菜单 |
| :---: | :---: |
| <img src="docs/screenshots/locations.webp" alt="地点树展开至版画工作室、版画柜和平放抽屉" width="310"> | <img src="docs/screenshots/add-menu.webp" alt="底部加号展开扇形菜单，提供新增物品、新增地点和新增标签三个入口" width="310"> |

## 本地开发与构建

使用带 TypeScript 类型擦除支持的 Node.js（22.18 或更高版本）、npm、JDK 17 或 21 和 Android SDK。设置 `JAVA_HOME`、`ANDROID_HOME`，安装 SDK Platform 37 和 Build Tools 37，并接受 SDK 许可证。构建脚本还会使用 Bash、OpenSSL 和 JDK 自带的 keytool。

```sh
npm ci
npm run typecheck
npm test
npm run android
```

构建自带 JS 和资源的独立安装包：

```sh
npm run apk
adb install -r dist/homebox.apk
```

首次构建会在 `.signing/` 生成此项目的私有签名。请单独备份整个目录，以便后续安装覆盖更新。该目录已加入 Git 忽略列表。Android 工程由 Expo prebuild 生成，原生配置集中在 `app.json`。
