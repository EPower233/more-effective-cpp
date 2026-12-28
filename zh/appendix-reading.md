# 附录 1　推荐读物

可能你对 `C++` 相关资讯的欲望还未饱足。别担心，还有更多— 多得是。以下列出我对 `C++` 进阶读物的推荐。我想不必特别声明，推荐当然是主观的。不过我愿意再说一次：推荐是主观的，你有选择。

## 书籍

`C++` 书籍成百成千，新的竞争者以极大的频率加入这场骚动之中。我并未看过所有这些书籍，仔细阅读过的也不是非常多，但我的经验是，其中有的非常好，有的并不理想。

下面开出来的书单是我自己在 `C++` 软体开发过程中遇到问题时的谘询对象。其他好书当然也有，但这些是我自己使用过的，所以我可以放心推荐。

从描述「语言本身」的书籍开始，应该是个好起点。除非你非常在乎这些书籍与官方标准文件之间的一些细微差异，否则我建议你阅读它们：

- The Annotated `C++` Reference Manual, Margaret A. Ellis andBjarne Stroustrup,Addison-Wesley, 1990, ISBN 0-201-51459-1.

- The Design and Evolution of `C++`, Bjarne Stroustrup, Addison-Wesley, 1994,ISBN 0-201-54330-3.

这两本书涵盖的不只是语言本身的描述，也解释了隐藏在设计之下的基本原理—。那是你无法从官方标准文件中获得的东西。The Annotated `C++` Reference Manual 如今已经不够完整（它出版之後，`C++` 又新增了一些语言特性— 见条款 35），从某方面说已经过气，但它仍然是语言核心方面（包括 templates 和 exceptions）的最佳参考书籍。The Annotated `C++` Reference Manual 遗漏的主题，大部份已涵盖於 The Design and Evolution of `C++` 之中，唯独欠缺 Standard Template Library（见条款 35）的讨论。这些书籍都不是学习指南或自修书，它们是参考书籍，但如果你不了解这些书籍所谈的东西，实在不能说是真正了解 `C++`。

至於 `C++` 语言及标准程式库方面的一般性参考书籍，没有谁比得上 `C++` 语言创造者所写的书：

- The `C++` Programming Language (Third Edition), BjarneStroustrup, Addison-Wesley, 1997, ISBN 0-201-88954-4.

从 `C++` 语言诞生伊始，Stroustrup 便涉及其设计、实作、应用、以及标准化。他知道的恐怕比任何其他人都多。他对 `C++` 语言特性的描述，形成了这本密度极高的读物。密度高主要是因为，资讯就是那么多。书中与 `C++` 标准程式库相关的各章篇幅，提供了 `C++` 重要部份的一个良好导入。

如果你即将跨越语言本身，努力思考如何有效运用 `C++`，可以考虑我的另一本书：

- Effective `C++`, Second Edition: 50 Specific Ways to Improve YourPrograms andDesigns, Scott Meyers, Addison-Wesley, 1998, ISBN0-201-92488-9.

此书组织风格类似本书，但涵盖不同（可说是较为基础）的题材。

有一本书的基调和我的 Effective `C++` 差不多，但涵盖主题不同：

- `C++` Strategies and Tactics, Robert Murray, Addison-Wesley, 1993,ISBN 0-201-56382-7.

Murray 的书在 template 相关设计方面特别著重，他在这上面贡献了两章。另有一章专注於「从 C 的开发迁徙至 `C++` 的开发」这个重要题目。我对 reference counting（参用计数，条款 29）的讨论亦是以 `C++` Strategies and Tactics 的观念为基础。

如果你是那种喜欢从读码过程中学习程式技术的人，下面这本书适合你：

- `C++` Programming Style, Tom Cargill, Addison-Wesley, 1992,ISBN 0-201-56365-7.

此书的每一章，一开始都以某些公开发行的 `C++` 软体做为例子，示范如何正确进行某些事情。然後 Cargill 开始解剖— 活体解剖— 每个程式，找出可能出现麻烦的地点、不良的设计选择，短暂易碎的实作决定、以及根本就错误的动作。然後他重写每一个例子，消除那些缺点。经过他的改造，程式码更强固、更易维护、更有效率、亦更容易移植，并且仍能解决原先的问题。任何 `C++` 程式员，特别是对那些需要检阅别人程式的人，最好能够留心此书带给我们的课题。

`C++` Programming Style 没有讨论的一个主题是 exceptions。Cargill 把他那对语言特性有特异功能的鹰眼摆在以下文章中，该文告诉我们，为什么写出「面对 exception 依然安全（所谓 exception-safe）」的程式，其困难度比大部份程式员所了解的更困难：

"Exception Handling: A False Sense of Security," `C++` Report,Volume 6, Number9, November-December 1994, pages 21-24.

如果你重视 exceptions 的使用，动手之前请先读过上篇文章。

一旦你精通了 `C++` 基本面，准备开始收成，你必须让自己熟悉：

- Advanced `C++`: Programming Styles and Idioms, James Coplien,Addison-Wesley,1992, ISBN 0-201-54855-0.

我常称此书为"the LSD book"（译注：Lysergic Acid Diethylamide 是一种迷幻药），因为它有紫色的封面，而且它会使你的心神膨胀。Coplien 涵盖某些直接而明确的素材，但他真正的焦点在於告诉你如何在 `C++` 中做到你不以为能够做到的事情。

想要将物件建构於另一个物件之上吗？他告诉你怎么做。想要回避强烈型别检验（strong typing）吗？他给你一个方法。想要在程式执行时为 classes 加上资料和函式吗？他为你解释如何进行。大部份时候，你大概只是循著他所叙述的技术前进，尽情地浏览，但有时候这些技术刚好可以提供你手上某个棘手问题的解答。

犹有进者，它揭露了 `C++` 可以做到什么样的事情。这本书可能令你骇怕，可能使你茫然，但是当你读完它，你再也不会像以前一样地看待 `C++` 了。

如果你打算设计和实作 `C++` 程式库，漏看以下书籍，只能说是有勇无谋：

- Designing and Coding Reusable `C++`, Martin D. Carroll andMargaret A. Ellis,Addison-Wesley, 1995, ISBN 0-201-51284-X.

Carroll 和 Ellis 讨论了程式库设计和实作上的许多实用方向，这些方向常被每个人忽略。好的程式库的特色是小、快、可扩充、容易升级、在 template 具现化时有优雅的表现、威力强大、而且稳健。没有一个人能够达到上述每一项要求，所以你必须有所取舍。Designing and Coding Reusable `C++` 验证这些取舍，并提供现实的忠告，告诉你如何达成你所选择的目标。

不论你写的软体是否应用於科学或工程，你都应该看看这本书：

- Scientific and Engineering `C++`, John J. Barton and Lee R.Nackman, Addison-Wesley, 1994, ISBN 0-201-53393-6.

此书第一部份为 FORTRAN 程式员解释 `C++`（这可不是件值得羡慕的工作），但是稍後所涵盖的技术几乎适用於任何领域。书中对 templates 的广泛运用，简直像一场革命；这或许是目前为止最先进的应用，我猜一旦你看过这些作者以 templates 完成的奇迹，你再也不会以为所谓 templates 只不过是比 macros 好一点的玩意儿。

压轴的是物件导向软体开发过程的 patterns 训练（见 p123）。这个主题描述於：

- Design Patterns: Elements of Reusable Object-Oriented Software,Erich Gamma,Richard Helm, Ralph Johnson, and John Vlissides,Addison-Wesley, 1995, ISBN 0-201-63361-2.

这本书对於 patterns 背後的概念，提供了一份导览。其主要贡献在於对可应用於众多领域之 23 个基本 patterns，加以分类整理。任何人翻阅这份分类目录，几乎一定可以找到一个你曾经於过去某时候自行发明的 pattern。而同时你也几乎一定会发现此书的设计优於你的设计。书中所提的 patterns 名称，几乎已经成为物件导向设计领域的标准辞汇。如果不知道这些名称，可能会造成你和你的同事之间沟通上的危机。此书特别重视软体应该如何设计和实作，才能将未来的演化优雅地纳入（见条款 32 和 33）。

Design Patterns 也以 CD-ROM 的形式呈现：

Design Patterns CD: Elements of Reusable Object-OrientedSoftware, Erich Gamma,Richard Helm, Ralph Johnson, and JohnVlissides, Addison-Wesley, 1998, ISBN 0-201-63498-8.

## 杂志刊物

喜欢 `C++` 硬梆梆素材的家伙们，这本刊物大概是你生活中唯一的乐趣：

- `C++` Report, SIGS Publications, New York, NY.

这本刊物做了一个神志清醒的决定，放弃"`C++` only" 的老根。不过由於持续增加与特定领域和特定系统有关的程式设计主题，并且做得很好，所以即使 `C++` 方面的题材偶尔「程度不够深」，整体而言仍然很有价值。

如果你喜欢 C 甚於 `C++`，或是如果你发现 `C++` Report 的题材太极端，或许可以在这本刊物中找到一些符合自己口味的文章：

- C/`C++` Users Journal, Miller Freeman, Inc., Lawrence, KS.

如其名称所示，这本刊物兼含 C 和 `C++`。其中 `C++` 文章对读者程度的要求，比 `C++` Report 所要求的低。此外，编辑群对於作者的约束很紧，所以刊出的文章相对比较主流。这有助於过滤掉狂暴边缘的某些想法，不过这也限制了你真正看到「锐利」技术的机会。

## 网路社群（Usenet Newsgroups）

有三个 Usenet 讨论群专注於 `C++` 这个大主题。一般性的、什么都可以上去的讨论群是 comp.lang.c++。这个场所进行全方位交易，从高阶程式技术的细微讨论，到胡说八道似的瞎扰和（谁谁谁喜欢 `C++` 啦，谁谁谁讨厌 `C++` 啦），再到全世界大学生在此火烧屁股地寻求作业协助，都有！这个讨论群上的卷籍实在是太多了。除非你有数个小时的自由时间，我想你会运用过滤器来帮你筛出粗糠中的小麦。选一个好点儿的过滤软体吧，粗糠很多呢！

1995 年 11 月， 一个有主持人驻守的 comp.lang.c++ 诞生了。这个名为 comp.lang.c++.moderated 的讨论群，也是用於 `C++` 及其相关主题的一般讨论，但主持人会删除特定平台上的问题和见解、线上常见问答集（on-line FAQ，推荐读物 Frequently Asked Questions）已涵盖的问题、口水战（不管是为了什么）、以及大部份 `C++` 程式开发者比较不感兴趣的话题。

一个范围更窄的讨论群是 comp.std.c++，它专注於 `C++` 标准规格的讨论。语言方面的专家多出没於此讨论群中。如果你那吹毛求疵的 `C++` 问题在其他讨论群上一直没有人回答，或回答得不令你满意，这里是发问的好地方。这个讨论群有主持人，所以「良讯/杂讯」比相当令人满意；你不会在这里看到任何作业请托。
