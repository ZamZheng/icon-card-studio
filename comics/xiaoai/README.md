# 小爱六格漫画排版工具

新一期使用 `schemaVersion: 2` 和默认配置 [`config/layout.v0.4.json`](config/layout.v0.4.json)（版式 v0.4.1）。从仓库根目录调用 `comics/xiaoai/cli.mjs`。已完成的旧工程应显式传入原版布局，以保持原有结果。

生成新背景图前读[成品风格母版规范](finished-page-style-master.md)，实际传入[成品风格母版](character/assets/style/finished-page-style-master.v1.png)校准清透色调、人物与场景质感、斜切分镜和文字区位。母版只提供视觉标准；每期故事、医学内容和文案必须来自当期脚本。

## 默认排版

| 项目 | v0.4.1 设置 |
| --- | --- |
| 画布 | 1080 × 1512，输出 2 倍 PNG |
| 分镜 | 六格，两列三行；相邻格斜切 30px、白缝 10px |
| 每格主标题 | Noto Sans SC，900 字重，35px；标题条高 60px |
| 标题与说明 | 标题条距格顶 1px；说明块设置 `attachToHeading: true` 时，按 `headingTop + headingHeight + captionGap` 定位，默认间距 0px |
| 标题宽度 | 用实际加载的字体测量；超出分镜时报错，不自动缩字或截断 |
| 总结栏 | 白色原标仅显示 `ICON` 字样；底部保留社区名称标识 |

每期输入需要六格内容、无字底图，以及从**该期实际底图**测得的六组 `artwork.crops`。渲染器按斜切参数合成画面，再叠加真实字体的文字和固定品牌元素。不要沿用其他期的裁切坐标。

```bash
npm ci
npm run setup:browser
node comics/xiaoai/cli.mjs plan --input path/to/content.json --output path/to/plan.json --stage storyboard
node comics/xiaoai/cli.mjs render --input path/to/content.json --output path/to/comic.png --stage storyboard
node --test comics/xiaoai/tests/*.test.mjs
```

`render` 同时输出预览 HTML、排版报告和可复现工程包。实际查看 PNG 与报告；检查文字完整、标题宽度、人物和医学示意。工具检查通过不代表内容已经获得视觉或医学审核。
