# 当前漫画工作流 · v0.4.1

当前默认配置是`layout.v0.4.json`，呈现细节见[approved-presentation.md](approved-presentation.md)。以下节点适用；旧工程显式传入原版配置保留。

工具由助手串联执行，没有后台监听或自动发布。Notion 一期一页，只维护原资料、当前脚本、分镜用字、示意确认和结果。仓库固定人物包、成品风格母版、技能入口、绘图约束、字体与排版组件；不保存每期医疗脚本。成品风格母版只作视觉校准，不作内容来源。

## 节点与工具

0. **接收任务**：用 Notion 连接器按数据源和期数查重，读取本期脚本、参考成图及状态。读取 `character/SKILL.md` 和 `config/character.lock.json`，沿用已确认人物，不重新设计模卡。
1. **解释任务**：实际读取 `config/integrations.json` 固定的 orange-line-illustration 版本，只提取一格一意、具体动作和空间因果；本栏目覆盖其橙色线描、小人物和重选角色要求。医学事实用权威原始来源核查，记录实际来源，医学审核仍由人完成。已有脚本尽量保留论点与顺序，拟改含义单列。
2. **视觉改编**：交付六格表：解释任务、景别与动作、标题、逐字短文、图标与示意标记。需要把抽象段落转成患者提问、切除前后对照、微观放大、医生报告等可见动作；不机械增加六套图标条。改编有记录，不悄悄覆盖原脚本。
3. **完整示意**：读取 handraw-style 的固定入口与索引，定位 FG-006，仅提取几何概括、成组明暗、电影镜头；排除其示例男性等主题。实际向 imagegen 传入当期内容资料、身份胸像、全身图、绘画层画风图、成品风格母版及必要模卡，按传入顺序解释职责。临床场景允许病号服、手术帽，身份与体型继续固定。每格主视觉与医学示意从当期脚本设计，成品风格母版只校准视觉，不转移内容。
4. **人工确认**：展示完整六格示意与用字表后停住。用户批准策略不等于批准尚未看到的示意；修改请求或沉默不视为同意。记录真实明确回复、当前 scriptVersion/boardVersion、内容摘要和示意 PNG 校验值。内容、版式或示意文件变更则确认失效，须重新确认影响部分。技术校验不能证明用户确实说过确认，助手不得自行制造证据。
5. **正式生成**：确认后运行正式计划，再回到身份、绘画层画风图和成品风格母版调用 imagegen，不把示意直接放大。编译 Prompt 是结构化建议；最终实际传给生图工具的 Prompt 另存，不能把事后编译稿说成实际调用稿。实际参考顺序要与工具一致。
6. **排版与回写**：文字、标题条、引线、对话框、原始 Logo 和社区标识由 HTML/SVG/CSS + Playwright 排版。检查中文、图示、人体、画风和品牌；仅文字变化优先改文字层。上传当前示意或正式图、无字图、实际 Prompt 和可复现工程包到同一期，重新取回检查附件。成图确认和医学审核独立，不自动发布。

## 生成背景图 · 成品风格母版校准

每期先读[成品风格母版规范](finished-page-style-master.md)，实际向图像工具传入本仓库的 `character/assets/style/finished-page-style-master.v1.png`、原人物身份图与绘画层画风图，按职责说明。成品母版仅校准蓝色环境清透无粉调、干净几何块面与成片阴影、人物五官和身形跨格一致、斜切分镜与标题/对白/道具/页脚区位。不得复用图中的手术、放疗、病房、医学示意、道具或文案；当期脚本和医学资料决定全部内容。背景图不生成文字或固定品牌，文字安全区按当期画面预留。生成后对照母版检查肤色、蓝色背景、受控笔触、人物脸型和比例，再进入真实字体排版。

## 实际入口

在仓库根目录安装锁定依赖与 Playwright 浏览器，沿用 README 的安装命令。每期采用 `schemaVersion: 2`，`columnId: xiaoai-treatment-journey`，填写六格 `panels`、`blocks` 及对应区域；`artwork.sourceFile` 指向真实无字源图，`artwork.crops` 记录当期六格裁切，`artwork.file` 为自动合成图。字号、颜色、标题形状和页脚来自 `config/layout.v0.4.json`，具体位置与断行可按本期画面调整。超出区域会报错，不无限缩小字体。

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

固定：身份与体型参考、原始品牌资产、字体资源、标题/正文/标签的层级、系列色彩关系。灵活：场景、镜头、人物大小、图示位置、对话与道具排版。蓝紫黄绿灰在需要时选系列色，不强迫所有场景同时使用。临床换装不改变角色身份。

示意只用于核对叙事、文字和视觉方向。一次成功示意与代码测试不能证明长期人物稳定；后续需用不同场景继续验证。永久母版不由新图自动替换。原康复卡片模板、字体加载、默认入口与依赖锁保持隔离。
