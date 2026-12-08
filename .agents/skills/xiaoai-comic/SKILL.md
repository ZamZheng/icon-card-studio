---
name: xiaoai-comic
description: 为本仓库的小爱六格漫画制作分镜与文字排版，使用固定角色画风、v0.4.1 斜切布局和品牌组件，并检查渲染结果。适用于新一期漫画及用户指定的版式调整。
---

# 小爱六格漫画

先读 [`comics/xiaoai/README.md`](../../../comics/xiaoai/README.md) 和 `comics/xiaoai/config/layout.v0.4.json`；需要生成新画面时再读 `comics/xiaoai/character/SKILL.md` 和 [成品风格母版](../../../comics/xiaoai/finished-page-style-master.md)。新一期使用 `schemaVersion: 2` 与默认 v0.4.1 布局；复现旧期时显式传入该期原布局，不改变旧版配置。

- **生成背景图**：实际传入 `character/assets/style/finished-page-style-master.v1.png`，仅校准清透无粉调的蓝色环境、几何块面与成片阴影、同一小爱、斜切节奏及标题/对白/页脚区位；身份仍以人物包为准，所有故事与医学内容来自当期脚本和资料，严禁复用母版中的手术、放疗、道具或文案。生成前按 [成品风格母版](../../../comics/xiaoai/finished-page-style-master.md) 逐项检查，背景图不生成文字。
- 六格分别确定主视觉、场景和必要的文字安全区；无字底图与文字层分离。`artwork.crops` 必须来自当期源图。
- 分镜边界采用配置中的 30px 斜切和 10px 白缝。每格主标题 35px、标题条高 60px；真实字体测宽，超界时报错，不缩字或截断。
- 需要紧贴标题的解释条设置 `attachToHeading: true`；工具用 `headingTop + headingHeight + captionGap` 计算纵向位置，当前间距为 0px。对话框及其他文字只按当期脚本放置。
- 总结栏使用 `brand.v2.json`，只显示原始白标上方的 `ICON`。底部保留社区名称标识；服装上的品牌随人物和衣料绘制。
- 调用 `plan` 与 `render` 后检查 PNG、预览和报告。内容、画面或版式变化时重新检查对应结果；不要把工具检查通过当作视觉或医学审核。
