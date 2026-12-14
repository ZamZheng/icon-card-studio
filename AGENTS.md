# 工具维护与生产约定

- 本仓库独立于Pink Bloom旧工具。固定蓝白母版；每期只输入已确认文案、期数和处理好的肖像，使用固定品牌原文件。
- 先读README、docs/approved-master.v1.md、docs/workflow.md和docs/typography.md。当前默认是用户已确认的蓝白母版V1（工具v0.3.0），图片字体选型是视觉近似，不声称精确识别原字体。
- 固定采用footer-arcs.v1.svg的低位四色大圆弧、连续浅蓝环带、收齐斜边的偶数行浅蓝底、独立居中的提醒栏盾牌、三条版26px/400最多三行、四条版24px/400最多两行的无加粗引导语；gentle-mobility使用hand-move.v1.svg。早期山峦/细波浪与旧活动图标仅留追溯，日常不得改回。要点正文默认21px/400，white-space:normal，满行自然换行。新一期按各条文意生成深蓝细线PNG图标，通过points[].icon传入原文件、meaning、source及可选viewBox；生成由GPT调用图像工具，Node只读取、校验、嵌入及归档。不得按条目序号复用前期图形。旧iconId/iconSemantic仅兼容；读docs/generated-icons.md。
- 正文通过真实HTML文字渲染，不把文案交给图片生成模型绘制；不得静默删减、重排、截断、缩小字号。
- 日常不得修改config/master.v1.json、模板或source以适配某一期；超容量报告具体区域，回到文案确认或另行维护母版。
- 使用Node24、npm ci和锁定Playwright浏览器。生产不要运行seal以绕过源码摘要错误。
- 维护后运行npm test与工程样张，实际查看图面，测试通过才发布新的工具版本。旧版本留Git标签。
- 用户文案、肖像、复现包、PNG和连接器凭证不自动提交GitHub。用户指定的固定Logo v1原文件已随工具包锁定；未来上传候选长期存私有Site，正式替换需新增资产版本。业务成品与复现包保存Notion。
- 不更改旧栏目SOP。新风格无每期背景设计/确认关卡，保留文案确认、最终视觉确认和独立医学审核。
- Node工具不内置Notion连接、不宣称无人值守。由GPT使用已授权连接器读取/回写Notion；失败如实报告。
- Site新部署保持owner-private，不能为程序下载方便改成公开。网站与工具包的源码分别有Git记录；修改配套网站时同步site/源码副本。

- 三要点自动选用config/master.v1.json的presets.3：标题64px/900统一两行、引导语26px/400与指定区域、小标题36.8px/800；其余见docs/three-point-layout.md。断句是每期确认输入，不把某一期的词句写死，不自动缩字。四要点保持原视觉。
