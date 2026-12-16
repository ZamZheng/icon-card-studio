# 当前漫画工作流 · v0.4

当前默认配置是`layout.v0.4.json`（版式 v0.4.2），呈现细节见[approved-presentation.md](approved-presentation.md)。第002期的 v0.3 配置与白标仍按原工程显式调用，避免历史成图变化。

工具由助手串联执行，没有后台监听或自动发布。Notion 一期一页，只维护原资料、当前脚本、分镜用字、示意确认和结果。仓库固定人物包、技能入口、绘图约束、字体与排版组件，不保存每期医疗脚本或参考成图。

## 节点与工具

0. **接收任务**：用 Notion 连接器按数据源和期数查重，读取本期脚本、参考成图及状态。读取 `character/SKILL.md` 和 `config/character.lock.json`，沿用已确认人物，不重新设计模卡。
1. **解释任务**：实际读取 `config/integrations.json` 固定的 orange-line-illustration 版本，只提取一格一意、具体动作和空间因果；本栏目覆盖其橙色线描、小人物和重选角色要求。医学事实用权威原始来源核查，记录实际来源，医学审核仍由人完成。已有脚本尽量保留论点与顺序，拟改含义单列。
2. **视觉改编与文本脚本**：详细脚本保留解释任务、景别与动作、医学边界；另在同一期详细脚本下维护独立的“文本脚本”，只列主标题、每格小标题、真正上画的对白或短解释、总结与固定品牌，空白项明确记“无”。先让画面承担能看懂的关系，再决定是否加文字；不机械增加六套正文、图标条。渲染输入的 `title`、`heading`、`blocks`、`summary` 是上画用字的唯一来源，工具导出 `.text-script.md` 和摘要，Notion 文本脚本要与其逐字核对。改编有记录，不悄悄覆盖原详细脚本。
3. **完整示意**：读取 handraw-style 的固定入口与索引，定位 FG-006，仅提取几何概括、成组明暗、电影镜头；排除其示例男性等主题。实际向 imagegen 传入本期视觉参考、身份胸像、全身图、最终画风图及必要模卡，按传入顺序解释职责。临床场景允许病号服、手术帽，身份与体型继续固定。当前期参考可控制画面洁净度，未经确认不得覆盖永久画风母版。背景色按每格场景选择；清透是光线与色彩关系，不等于全蓝或全灰。**六格底图均将主体与关键图示往右下放，左上约五分之一留低细节给主标题和副标题；先有安全区再绘制，不靠遮盖补救。**可数的预约格、日程格、剂量柱图属于医学信息：不使用 3～6 个大格暗示整个疗程只有 3～6 次；如画具体对比，按当期来源核实适用情境，不能推广为人人固定次数。生图完成后测定真实六格源裁切，v0.4 工具按固定斜线与白缝自动合成；不依靠生图模型碰巧画出整齐斜边。每格镜头和主体动作仍按脚本单独设计，不能只靠斜边制造变化。
4. **人工确认**：展示完整六格示意与用字表后停住。用户批准策略不等于批准尚未看到的示意；修改请求或沉默不视为同意。记录真实明确回复、当前 scriptVersion/boardVersion、内容摘要和示意 PNG 校验值。内容、版式或示意文件变更则确认失效，须重新确认影响部分。技术校验不能证明用户确实说过确认，助手不得自行制造证据。
5. **正式生成**：确认后运行正式计划，再回到身份和画风原参考调用 imagegen，不把示意直接放大。编译 Prompt 是结构化建议；最终实际传给生图工具的 Prompt 另存，不能把事后编译稿说成实际调用稿。实际参考顺序要与工具一致。
6. **排版与回写**：文字、标题条、引线、对话框、原始 Logo 和社区标识由 HTML/SVG/CSS + Playwright 排版。**解释型副标题一律设 `attachToHeading: true`，紧贴该格主标题下方；不用格底说明条。**对白按发问者位置安排。检查中文、图示、人体、画风和品牌；仅文字变化优先改文字层。核对工具导出的 `.text-script.md` 与 Notion 文本脚本及最终 PNG 中的字，防止详细脚本里的不上画说明混进画面。上传当前示意或正式图、无字图、实际 Prompt 和可复现工程包到同一期，重新取回检查附件。成图确认和医学审核独立，不自动发布。

## 实际入口

在仓库根目录安装锁定依赖与 Playwright 浏览器，沿用 README 的安装命令。每期采用 `schemaVersion: 2`，`columnId: xiaoai-treatment-journey`，填写六格 `panels`、`blocks` 及对应区域；`artwork.sourceFile` 指向真实无字底图，`artwork.crops` 指定六格源区域，`artwork.file` 是自动合成结果。字号、颜色、标题形状、斜切角度与页脚来自 `config/layout.v0.4.json`。标题测量字宽，caption 可设 `attachToHeading: true`；具体横向位置和语义断行按当期画面调整。超出区域会报错，不无限缩小字体。

```bash
node comics/xiaoai/cli.mjs plan --input path/to/content.json --output output/plan.json --stage storyboard
node comics/xiaoai/cli.mjs render --input path/to/content.json --output output/storyboard.png --stage storyboard
node --test comics/xiaoai/tests/*.test.mjs
# 用户明确确认当前版本和当前 PNG 后，才允许以下正式入口
node comics/xiaoai/cli.mjs plan --input path/to/content.json --output output/final-plan.json --stage final
node comics/xiaoai/cli.mjs render --input path/to/content.json --output output/final.png --stage final
```

正式入口要求 `confirmation` 为当前内容版本的用户确认，包含真实回复证据及 `previewSha256`；`storyboardPreview.file` 必须实际存在且哈希相符。只有布尔标记不足以绕过校验。默认 `--stage storyboard` 永远不能被表述为已正式批准。

## 稳定与灵活

固定：身份与体型参考、原始品牌资产、字体资源、标题/正文/标签的层级、系列色彩关系。灵活：场景、镜头、人物大小、图示位置、对话与道具排版、蓝灰背景占比。蓝紫黄绿灰在需要时选系列色，不强迫所有场景同时使用。临床换装不改变角色身份。

示意只用于核对叙事、文字和视觉方向。一次成功示意与代码测试不能证明长期人物稳定；后续需用不同场景继续验证。永久母版不由新图自动替换。原康复卡片模板、字体加载、默认入口与依赖锁保持隔离。
