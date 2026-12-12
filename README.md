# AS Monitor V1.1

macOS Safari 网页扩展，可监测中国大陆的 iPhone 选购配置及香港门店自提状态。

## 构建与使用

用完整 Xcode 打开 `ASMonitorReloadedXcode/AS Monitor/AS Monitor.xcodeproj`，选择 `AS Monitor (macOS)` 和 My Mac，运行后在 Safari 设置的扩展列表启用 AS Monitor，并允许访问对应地区的 Apple 网站。使用本机构建的临时签名版本时，Safari 可能要求开启开发者选项中的「允许未签名的扩展」。

在 Safari 工具栏打开插件，选择地区、型号、容量及颜色，添加监听规则后点击「开始监听」。快速模式每条规则最多检查十次。香港规则须识别到可自提门店才会命中。命中后由用户在 Apple 页面核对配置并确认加入购物袋。

## V1.1

每条规则使用独立的页面标识，观察结果按规则串行写入。插件核对具体配置页标题后，再读取可用的购物袋按钮或门店取货状态。官网结构变化或页面未提供足够证据时，库存可能显示未知。

扩展代码位于 `safari-apple-hk-monitor/`，Xcode 使用工程内的共享资源副本。运行 `node --test tests/*.test.cjs` 检查配置匹配和库存判断。

macOS 应用目标在 Xcode 编译资源后、签名前自动清理 `AppIcon.icns` 内各 PNG 的 EXIF，并回读校验。图标缺失、损坏或校验失败会中止构建。使用 Release 配置构建后，将生成的 `AS Monitor.app` 压缩即可。
