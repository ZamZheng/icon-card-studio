# 小爱的乳腺癌治疗之旅 · 六格漫画框架

生成新背景图前读取[成品风格母版规范](finished-page-style-master.md)，实际传入[成品风格母版](character/assets/style/finished-page-style-master.v1.png)。这张图只校准通透光线、人物与场景质感、斜切分镜和文字区位；蓝色和灰色背景按当格脚本需要选择，不套用全页色滤镜。每期内容另从当期脚本和医学资料建立。

新一期默认采用 **v0.4.4 / 斜切六格**。先读 [当前工作流](narrative-workflow.md) 与 [呈现规范](approved-presentation.md)，使用 `schemaVersion: 2` 和 `config/layout.v0.4.json`。工具将六格源画面按固定斜线裁切；每格短标题 35px、标题条高 60px，解释型副标题必须设 `attachToHeading: true` 紧贴本格主标题，标题加高时说明文字自动下移。生图底图的主体与关键图示向右下安排，左上约五分之一留低细节文字安全区。紫色总结栏只显示原始白标的上半部 ICON。标题仍按真实字宽自适应，超界报错，不缩字或截断；结论卡左对齐。第002期及其他旧工程显式保留各自的 v0.3 布局与白标，便于逐像素复现。正式入口仍要求当前稿和实际示意文件的用户确认。以下为保留兼容的 v0.1 工程诊断说明，不是当前视觉标准。

每期详细分镜下另维护“文本脚本”：只记录真正上画的主标题、小标题、必要对白和短解释、总结及固定品牌。渲染器同时输出 `*.text-script.md` 并在报告中记录摘要，供逐字核对；详细脚本中的医学解释不会自动变成画面正文。日程图形不可用 3～6 个大格暗示完整放疗疗程只有 3～6 次，具体可数方案须有当期医学依据。

新版 `content.json` 的 `artwork` 同时指定生成底图、六格源裁切及合成图路径，示例：

```json
"artwork": {
  "sourceFile": "artwork-generated.png",
  "file": "artwork.png",
  "crops": [
    {"box": [8, 106, 517, 435], "focusY": 1},
    {"box": [535, 106, 518, 435]},
    {"box": [8, 550, 511, 381]},
    {"box": [528, 550, 525, 381]},
    {"box": [8, 940, 520, 410]},
    {"box": [537, 950, 516, 400], "focusY": 0, "topPad": 55}
  ]
}
```

坐标取自**当期真实源图**，不能照搬此示例。渲染时工具自动按 `artworkComposition` 的斜度与白缝裁切并保存 `artwork.png`；源图和合成图一起进入工程包。带副说明的格子在 caption block 上加 `"attachToHeading": true`，工具自动按标题高度与配置间距放置，不再手填纵向坐标。生成时仍须将人物和图示放在文字安全区；斜线工具负责分镜边界，画面内部的机位、动作和空间层次由当期分镜决定。

首版 `xiaoai-workflow-0.1.0`，状态为**可运行的调试框架，版式未视觉定稿**。本模块位于已有ICON工具仓库内，沿用其锁定的真实中文字体、原始Logo与社区双瓣标识。旧康复卡片入口与模板不变。

日常入口：本栏目的已授权工作台（具体地址仅保存在内部配置）。助手调用入口：[xiaoai-comic/SKILL.md](../../.agents/skills/xiaoai-comic/SKILL.md)。

## 已固定与可调试

固定：用户指定的完整小爱人物包；最终画风校准图；FG-006方向；ICON原始品牌；完整“向光而行 粉红伙伴社区”落款；文字与图像分离。

可调：六格尺寸、标题/解释/标签区域、字体层级、留白、文字上下位置、画面焦点与图标尺寸。默认是1080×1440设计画布、2倍PNG。字号与新漫画版式为首轮建议，没有继承旧卡片的已确认状态。

`config/layout.v0.1.json` 控制设计；`content.json` 只提供本期文案和素材。换场景不修改人物母版；局部排版位置先用 `bodyPlacement: top|bottom` 和 `focusX/focusY` 调整。更多版式能力以后再扩展，不先造复杂后台。

## 执行

Node.js 24。在仓库根目录安装现有锁定依赖与浏览器：

```bash
npm ci
npm run setup:browser
node comics/xiaoai/cli.mjs plan --input comics/xiaoai/examples/diagnostic.json --output output/xiaoai/plan.json
node comics/xiaoai/cli.mjs render --input comics/xiaoai/examples/diagnostic.json --output output/xiaoai/diagnostic.png --diagnostic
node --test comics/xiaoai/tests/*.test.mjs
```

`plan` 输出六格几何位置、文字预留区与无字绘图Prompt。助手应读取角色skill并实际传入参考图片；路径清单不等于生图工具收到图片。编译结果是起点，不能替代资料核实和视觉构思。

普通内容输入（栏目ID必须匹配，拿错其他栏目的文件会直接报错）：

```json
{
  "columnId": "xiaoai-treatment-journey",
  "schemaVersion": 1,
  "issue": 1,
  "title": "本期主标题",
  "pageArt": "./six-panel-no-text.png",
  "approvals": {"storyboard": true},
  "medicalReview": "pending_review",
  "panels": [
    {"heading": "短标题", "explanation": "一到两行短解释。", "scene": "具体镜头和场景", "bodyPlacement": "top", "icons": [{"label": "关键概念", "file": "./icon.png"}]}
  ]
}
```

示例中panels展示一格的字段结构，实际必须恰好六项。可以用整页pageArt，或各格单独提供art图片；支持PNG/JPEG/WebP，本地路径相对输入JSON，拒绝直接远程URL。图片已包含图标时，标签可写 `{"label":"关键概念","location":"in-art"}`；程序不声称能自动验证图标含义，仍需实际看图。解释位置为top/bottom，焦点0–100。

```bash
node comics/xiaoai/cli.mjs preview --input /work/issue/content.json --output /work/issue/comic.html
node comics/xiaoai/cli.mjs render --input /work/issue/content.json --output /work/issue/comic.png
# 调试版式时可指定配置，配置随工程包保存
node comics/xiaoai/cli.mjs render --input /work/issue/content.json --config /work/issue/layout.json --output /work/issue/comic.png
```

正常模式需要真实底图、已确认示意和正整数期数。`--diagnostic`允许缺画面，但有醒目的工程标记，不能当作正式成品。

结果：PNG、自包含预览HTML、技术报告、`.bundle/`目录。工程包包含实际文案、布局、使用的图像原文件、预览、报告及PNG；把目录压缩后存回Notion。字体嵌入预览，不依赖字体CDN。报告检查文字完整、文字溢出、图片解码和实际字体；不自动缩字删字，不代替医学/视觉审核，失败不覆盖此前PNG。

## 固定品牌与角色

字体按栏目隔离：当前入口只接受小爱的columnId、layout和fontProfile，fonts.mjs只登记本栏目的真实字族与字重。共享字体包不等于共享排版配置；每次独立渲染的CSS与浏览器页面不会改动其他栏目。以后新增字族需在本模块登记并安装锁定资源；未知字体报错，不回退系统字库。不通过修改旧栏目字号或替换共享字体文件满足新栏目要求。

人物包原始文件保存在 `character/`，SHA-256在 `config/character.lock.json`。来自用户指定“ICON人物包-v2（小爱）.zip”，不是重新生成的候选。模卡仅负责结构，最终画风见 `character/assets/style/style-master.png`。

页头Logo与社区标识复用仓库 `assets/brand/`。正文和落款由本地Noto Sans SC排版，数字用Roboto Condensed真实斜体。原始Logo不重绘；社区名称完整且分色。画面中的左胸Logo透视贴合需要单独调试，当前固定页头/页脚组件不能冒充衣服透视合成能力。

## Notion与下一轮

连接配置只保存工作台ID、固定上游地址和版本，不保存密钥。实际Notion读取、上传、附加和取回由助手使用已授权连接器完成；没有自动监听、Webhook或常驻服务。流程与字段映射见 [workflow.md](workflow.md)。

先确认工程样张的文字层级与六格尺寸，再用真实脚本测试无字绘图、人物一致性和预留区。最后调图标与衣服Logo。技术样张通过不等于用户已经确认漫画视觉。

## v0.4.3 页头与序号色

主标题固定单行；深蓝底条与左右黄色斜切边条共享 header.ribbon 几何参数，底条宽 1044px、高 100px。标题在安全宽度内按真实字体测量，超界或手动换行即报错，请改标题文字，不缩字、不扩条。六格序号黄与页头边条统一使用锁定 ICON 黄 #ffcf00，不再被呈现层覆盖为偏灰黄。单格副标题可按当期文本设置较小字号并启用单行检查；须保持紧贴主标题。旧工程使用各自归档的 layout.json 复现。


## v0.4.4 页头黄色边条

保持 v0.4.3 页头宽高、ICON 黄与两侧边条的大致占比；默认 accentStyle 采用不对称折角：左侧上缘略错位，右侧底端收成折角，不做镜像对齐。深蓝底条与黄色形状仍从同一组 header.ribbon 参数生成，主标题依旧强制单行。旧 F2 工程使用归档 layout.json 复现。

