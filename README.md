# More Effective C++

[在线阅读](https://epower233.github.io/more-effective-cpp/) · [中文目录](https://epower233.github.io/more-effective-cpp/zh/) · [English contents](https://epower233.github.io/more-effective-cpp/en/) · [EPower 的计算机书架](https://github.com/EPower233/EPower-Books)

Scott Meyers 著。全书 35 个进阶条款，讨论指针与引用、异常处理、效率和面向对象设计。根据[中文版署名表](https://epower233.github.io/more-effective-cpp/zh/title-page.html)，侯捷撰写[译序](https://epower233.github.io/more-effective-cpp/zh/preface.html)和[导读](https://epower233.github.io/more-effective-cpp/zh/introduction.html)，第 1–28 条署名 ZHC，第 29–35 条署名 WQ。

## 按主题选读

| 条款 | 中文 | English |
| ---: | --- | --- |
| 1 | [指针与引用的区别](https://epower233.github.io/more-effective-cpp/zh/item-01.html) | [Item 1](https://epower233.github.io/more-effective-cpp/en/item-01.html) |
| 8 | [new 和 delete 的不同含义](https://epower233.github.io/more-effective-cpp/zh/item-08.html) | [Item 8](https://epower233.github.io/more-effective-cpp/en/item-08.html) |
| 13 | [通过引用捕获异常](https://epower233.github.io/more-effective-cpp/zh/item-13.html) | [Item 13](https://epower233.github.io/more-effective-cpp/en/item-13.html) |
| 30 | [代理类](https://epower233.github.io/more-effective-cpp/zh/item-30.html) | [Item 30](https://epower233.github.io/more-effective-cpp/en/item-30.html) |

## 附录与出处

中文附录另收陈崴翻译的[在 C++ 中计算物件个数](https://epower233.github.io/more-effective-cpp/zh/appendix-counting.html)和[为智能指标实作 operator->*](https://epower233.github.io/more-effective-cpp/zh/appendix-smart-pointers.html)。查找示例中的类、函数或模板，可用[英文示例索引](https://epower233.github.io/more-effective-cpp/en/examples-index.html)。

[推荐读物](https://epower233.github.io/more-effective-cpp/zh/appendix-reading.html) · [英文版版权页](https://epower233.github.io/more-effective-cpp/en/front-matter.html) · [英文版致谢](https://epower233.github.io/more-effective-cpp/en/acknowledgments.html)

## 阅读与检索

有两种语言的章节可选“中文”“English”或“中英对照”。对照时，宽屏左右并排，窄屏上下排列，两种语言随页面一起滚动。

按 `Ctrl+K`、`⌘K` 或 `/` 搜索全书。打开 **Aa** 可调字号、行距和纸色，也可打开“单页与打印版”。用“书签与笔记”标记段落，回到首页可继续阅读。进度、书签和笔记保存在当前浏览器。

## 同系列

[Effective C++](https://epower233.github.io/effective-cpp/) · [Effective STL](https://epower233.github.io/effective-stl/) · [Effective Modern C++](https://epower233.github.io/effective-modern-cpp/)

## 本地预览

在仓库根目录使用 Node.js 22，以下命令适用于 Bash。

```sh
npm ci
export PAGES_BASE_PATH=/more-effective-cpp/
npm run build
npm run preview
```

打开终端显示的预览地址。若从网站根路径提供内容，将 `PAGES_BASE_PATH` 设为 `/`。
