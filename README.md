# Jaimee 时装作品集

这是原有静态站点的交互模板，无需安装依赖或构建。首页粉色软胶和六组时装示例图由 AI 生成。项目名称、年份、分类和介绍也是示例，正式发布前请换成学生本人的作品和资料。原先的图片保留在 `images/artworks/`。

## 本地预览

在仓库根目录运行以下命令，然后打开 [本机预览](http://127.0.0.1:8174/)。

```sh
python3 -m http.server 8174 --bind 127.0.0.1
```

- 轻点一次出现一张项目照片。拖动只拉伸软胶，松手后可以在回弹过程中再次抓取。两根手指从软胶上开始可以向两边拉。点底部回转箭头可复位。声音默认关闭。
- 拖动掉落的照片可以调整位置。快速甩出后，照片会沿松手方向滑行，撞到边缘或其他照片会弹开。停一下再松手可以原地放好，单击仍会打开项目。
- 用 Tab 选中软胶，按空格或回车也能操作。详情页支持左右方向键和 Esc。
- 右上角 Projects 可直接查看全部项目。详情链接可单独分享，例如 `projects.html#soft-armour`。
- 直接双击 `index.html`、浏览器不支持 WebGL 2 或系统开启减少动态效果时，首页会使用简化效果。完整交互请通过本地服务器或静态站点预览。

## 照片交互

`js/fragments.js` 根据松手前的移动轨迹计算速度，抓住照片的不同位置会影响旋转幅度。系统开启减少动态效果时，仍可拖动照片，松手即停。运行 `node --test tests/*.cjs` 可检查照片和软胶的物理模拟。

## 软胶手感预览

物理模型在 `js/slime.js`。每秒固定模拟 150 步，碰到手指时压入表面，拖拽后由弹性和黏性两部分控制复位。`buildCharms` 按贴图位置约束金属和珍珠，换图后需要一并调整。`js/gel.js` 负责把位移传给 WebGL 曲面。运行 `node --test tests/slime.test.cjs` 可验证点按、慢回弹、帧率一致性和双指稳定性。

## 换成正式作品

1. 把照片放进仓库中的自建目录，例如 `images/projects/drape/`。保留文件扩展名并注意大小写。
2. 在 [js/portfolio.js](js/portfolio.js) 里修改 `name`、`bio` 和 `email`。邮箱留空时联系页显示 Email coming soon。网页标题和首页简介在对应 HTML 文件的 head 里。
3. 替换 `projects` 数组中的示例对象。每一项对应一张碎片和一页项目详情。下面的例子展示一件作品如何放两张照片。

```js
{
  id: 'drape',
  title: 'Drape',
  year: '2026',
  discipline: 'Womenswear',
  description: 'Write the project introduction here.',
  images: [
    { src: 'images/projects/drape/cover.webp', alt: 'Front view of the finished garment' },
    { src: 'images/projects/drape/detail.webp', alt: 'Detail of the folded sleeve' }
  ]
}
```

- 每个项目至少有一张图。`images` 的第一张会作为封面，首页和索引会居中裁切，详情按顺序展示原图比例。About 和 Contact 的拼贴也从项目封面取图。
- 封面路径以 `images/demo/` 开头时，详情自动显示 Sample project。使用正式图片目录后标记自动消失。
- `id` 用唯一的小写英文、数字和短横线。链接分享后尽量保持不变。
- 项目按数组顺序掉落。超过六个时，首页每六个换一组。Projects 一页列出全部项目。

## 交互素材

软胶贴图为 `images/slime.webp`。如换成自己的图，建议使用透明背景、宽高比 5:4、主体占满画面的图片。形状差异较大时，在 `js/gel.js` 调整曲面参数和 `css/style.css` 中的高光位置。两种手形光标分别为 `images/hand.svg` 和 `images/pinch.svg`。

站点采用相对路径，可以放在 GitHub Pages 的项目子路径下。正式上线前请核对英文简介、学校与专业名称、联系方式、全部项目和图片授权。
