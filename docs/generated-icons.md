# 按每条文意生成图标

v0.2.0 将“按文意生成”落实为 GPT 与渲染器之间的原文件协议。GPT 负责理解文案并调用会话中实际可用的图像工具；Node 不调用生图 API，不按条目序号挑选旧图形，也不自动判断医学语义。生成能力不可用时报告缺口，不以旧图标冒充新生成结果。

## 每期步骤

1. 从每条已确认文案提取一个核心含义，避免把整条文字塞进图标。例如“反复复查和持续照护”可表现为复查日历与循环箭头；这是语义示例，不是固定的第四条图标。
2. 读取 [icon-generation.v1.json](../config/icon-generation.v1.json)，按 meaning 调用图像工具。统一 #04274b 深蓝细线、透明背景、圆角端点；无文字、阴影或渐变，83px 显示时清楚。不要为了图形复杂而捏造医学操作。
3. 取得实际 PNG 原文件。每条一张文件最直接，也可使用一个透明图集；图集需读取实际尺寸，逐项测量 viewBox，不能假设模型必然输出指定分辨率。
4. 将图标原文件与以下 icon 对象放到本次运行目录。路径相对 content.json 解析。写明本条含义和来源；不要将临时下载 URL 当作文件。
5. 渲染后实际看图，核对语义、透明背景、统一线宽和视觉体量。原图、报告、裁切及来源随复现包保存到同一期 Notion，不向 GitHub 累积每期素材。

## 输入协议

每条知识点可提供：

```json
{
  "heading": "本条小标题",
  "body": "本条正文自然排满栏宽，不人为按标点断行。",
  "icon": {
    "file": "icons/follow-up.png",
    "meaning": "反复复查和持续照护",
    "source": "image_gen / icon-generation.v1"
  }
}
```

复用一张本期生成的透明图集时，icon.file 指向相同 PNG，每条另给可选的 viewBox，顺序为 `[x, y, width, height]`。例如实际图集为1200×1200时，左上象限可用 `[0, 0, 600, 600]`，但最终应按实际图形边界和安全留白调整。单独图标不需要 viewBox。

file、meaning、source 必填；viewBox 必须落在真实 PNG 画布内。只接受能解码的本地 PNG 原文件，输入图标上限20MiB。单条 icon 与旧 iconId/iconSemantic 互斥，避免多重来源造成歧义。source 是执行者提供的来源记录，不表示工具独立验证了生成服务身份。

## 渲染与复现

工具内嵌 PNG 原字节；图集通过安全的 SVG viewBox 定位，不改写 PNG，不把定位包装称为原始矢量路径。报告中的 icons 记录含义、来源、SHA-256、viewBox 和包内路径。复现包将原图存为 `icons/<sha256>.png`，重写包内输入路径；同一图集只存一份，脱离原工作目录也能复现。

```bash
npm run render -- --input /tmp/run/content.json --portrait /tmp/run/portrait.png --output /tmp/run/card.png
# 使用同版工具，从复现包取回本期图标、肖像和Logo
npm run render -- --input /tmp/run/card.bundle/content.json --logo /tmp/run/card.bundle/logo.png --output /tmp/reproduced.png
```

工具不保存图像服务 Token，也没有 `/generate-icons` HTTP 接口。图标生成和 Notion 读写由 GPT 的已授权连接器协作完成。

## 旧输入兼容

config/icons.json、iconId 和 iconSemantic 继续用于历史数据、明确要求复用的已审核资产和通用工程样张；未知 ID 报错、未知语义记录回退原因。正常新一期按照上述流程生成专用图标，不能因旧注册表中有一个相近图形就跳过生成。报告中的 reason 会区分 per-point-asset、explicit 和 semantic。
