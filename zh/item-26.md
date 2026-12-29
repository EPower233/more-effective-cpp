# Item M26：限制某个类所能产生的对象数量

你很痴迷于对象，但是有时你又想束缚住你的疯狂。例如你在系统中只有一台打印机，所以你想用某种方式把打印机对象数目限定为一个。或者你仅仅取得 16 个可分发出去的文件描述符，所以应该确保文件描述符对象存在的数目不能超过 16 个。你如何能够做到这些呢？如何去限制对象的数量呢？

如果这是一个用数学归纳法进行的证明，你会从 n=1 开始证明，然后从此出发推导出其它证明。幸运的是这既不是一个证明也不是一个归纳。而从 n=0 开始更具有启发性，所以我们就从这里开始。你如何能够彻底阻止对象实例化（instantiate）呢？

## 允许建立零个或一个对象

每次实例化一个对象时，我们很确切地知道一件事情：“将调用一个构造函数。”事实确实这样，阻止建立某个类的对象，最容易的方法就是把该类的构造函数声明在类的 private 域：

~~~cpp
class CantBeInstantiated {
private:
  CantBeInstantiated();
  CantBeInstantiated(const CantBeInstantiated&);
...
};
~~~

这样做以后，每个人都没有权力建立对象，我们能够有选择性地放松这个限制。例如如果想为打印机建立类，但是要遵守我们只有一个对象可用的约束，我们应把打印机对象封装在一个函数内，以便让每个人都能访问打印机，但是只有一个打印机对象被建立。：

~~~cpp
class PrintJob;                           // forward 声明
                                          // 参见Effective C++条款34
class Printer {
public:
  void submitJob(const PrintJob& job);
  void reset();
  void performSelfTest();
...
friend Printer& thePrinter();
private:
  Printer();
  Printer(const Printer& rhs);
  ...
};
Printer& thePrinter()
{
  static Printer p;                          // 单个打印机对象
  return p;
}
~~~

这个设计由三个部分组成，第一、Printer 类的构造函数是 private。这样能阻止建立对象。第二、全局函数 thePrinter 被声明为类的友元，让 thePrinter 避免私有构造函数引起的限制。最后 thePrinter 包含一个静态 Printer 对象，这意味着只有一个对象被建立。客户端代码无论何时要与系统的打印机进行交互访问，它都要使用 thePrinter 函数：

~~~cpp
class PrintJob {
public:
  PrintJob(const string& whatToPrint);
  ...
};
string buffer;
...                                          //填充buffer
thePrinter().reset();
thePrinter().submitJob(buffer);
~~~

当然你感到 thePrinter 使用全局命名空间完全是多余的。“是的” ，你会说，“全局函数看起来象全局变量，但是全局变量是 gauche(笨拙的)，我想把所有与打印有关的功能都放到 Printer 类里。”好的，我绝不敢与使用象 gauche 这样的词的人争论（Lippman 的一贯幽默），这很简单，只要在 Prihter 类中声明 thePrinter 为静态函数，然后把它放在你想放的位置。就不再需要友元声明了。使用静态函数，如下所示：

~~~cpp
class Printer {
public:
  static Printer& thePrinter();
  ...
private:
  Printer();
  Printer(const Printer& rhs);
  ...
};
Printer& Printer::thePrinter()
{
  static Printer p;
  return p;
}
~~~

用户使用 printer 时有些繁琐：

~~~cpp
Printer::thePrinter().reset();
Printer::thePrinter().submitJob(buffer);
~~~

另一种方法是把 thePrinter 移出全局域，放入 namespace（命名空间）（参见 Effective `C++` 条款 28）。命名空间是 `C++` 一个较新的特性。任何能在全局域声明东西也能在命名空间里声明。包括类、结构、函数、变量、对象、typedef 等等。把它们放入命名空间并不影响它们的行为特性，不过能够防止在不同命名空间里的实体发生命名冲突。把 Printer 类和 thePrinter 函数放入一个命名空间，我们就不用担心别人也会使用 Printer 和 thePrinter 名字；命名空间能够防止命名冲突。

命名空间从句法上来看有些象类，但是它没有 public、protected 或 private 域。所有都是 public。如下所示，我们把 Printer、thePrinter 放入叫做 PrintingStuff 的命名空间里：

~~~cpp
namespace PrintingStuff {
  class Printer {                          // 在命名空间
  public:                                 // PrintingStuff中的类
    void submitJob(const PrintJob& job);
    void reset();
    void performSelfTest();
    ...
    friend Printer& thePrinter();
  private:
    Printer();
    Printer(const Printer& rhs);
    ...
 };
 Printer& thePrinter()                   // 这个函数也在命名空间里
 {
    static Printer p;
    return p;
 }
}
                                        // 命名空间到此结束
~~~

使用这个命名空间后，客户端可以通过使用 fully-qualified name（完全限制符名）（即包括命名空间的名字），

~~~cpp
PrintingStuff::thePrinter().reset();
PrintingStuff::thePrinter().submitJob(buffer);
~~~

但是也可以使用 using 声明，以简化键盘输入：

~~~cpp
using PrintingStuff::thePrinter;    // 从命名空间"PrintingStuff"
                                    //引入名字"thePrinter"
                                     // 使其成为当前域
thePrinter().reset();               // 现在可以象使用局部命名
thePrinter().submitJob(buffer);    // 一样，使用thePrinter
~~~

在 thePrinter 的实现上有两个微妙的不引人注目的地方，值得我们看一看。第一，唯一的 Pritner 对象是位于函数里的静态成员而不是在类中的静态成员，这样做是非常重要的。在类中的静态对象实际上总是被构造（和释放），即使不使用该对象。与此相反，只有第一次执行函数时，才会建立函数中的静态对象，所以如果没有调用函数，就不会建立对象。（不过你得为此付出代价，每次调用函数时都得检查是否需要建立对象。）建立 `C++` 一个理论支柱是你不需为你不用的东西而付出，在函数里，把类似于 Printer 这样的对象定义为静态成员就是坚持这样的理论。你应该尽可能坚持这种理论。

与一个函数的静态成员相比，把 Printer 声明为类中的静态成员还有一个缺点，它的初始化时间不确定。我们能够准确地知道函数的静态成员什么时候被初始化：“在第一次执行定义静态成员的函数时”。而没有定义一个类的静态成员被初始化的时间。`C++` 为一个 translation unit（也就是生成一个 object 文件的源代码的集合）内的静态成员的初始化顺序提供某种保证，但是对于在不同 translation unit 中的静态成员的初始化顺序则没有这种保证（参见 Effective `C++` 条款 47）。在实际使用中，这会给我们带来许多麻烦。当函数的静态成员能够满足我们的需要时，我们就能避免这些麻烦。在这里的例子里，既然它能够满足需要，我们为什么不用它呢？

第二个细微之处是内联与函数内静态对象的关系。再看一下 thePrinter 的非成员函数形式：

~~~cpp
Printer& thePrinter()
{
  static Printer p;
  return p;
}
~~~

除了第一次执行这个函数时（也就是构造 p 时），其它时候这就是一个一行函数——它由“return p;”一条语句组成。这个函数最适合做为内联函数使用。然而它不能被声明为内联。为什么呢？请想一想，为什么你要把对象声明为静态呢？通常是因为你只想要该对象的一个拷贝。现在再考虑“内联”意味着什么呢？从概念上讲，它意味着编译器用函数体替代该对函数的每一个调用，不过非成员函数还不只这些。非成员函数还有其它的含义。它还意味着 internal linkage（内部链接）。

通常情况下，你不需要理解这种语言上令人迷惑的东西，你只需记住一件事：“带有内部链接的函数可能在程序内被复制（也就是说程序的目标（object）代码可能包含一个以上的内部链接函数的代码），这种复制也包括函数内的静态对象。”结果如何？如果建立一个包含局部静态对象的非成员函数，你可能会使程序的静态对象的拷贝超过一个！所以不要建立包含局部静态数据的非成员函数。

但是你可能认为建立函数来返回一个隐藏对象的引用，这种限制对象的数量的方法是错误的。也许你认为只需简单地计算对象的数目，一旦需要太多的对象，就抛出异常，这样做也许会更好。如下所示，这样建立 printer 对象，：

~~~cpp
class Printer {
public:
  class TooManyObjects{};                   // 当需要的对象过多时
                                            // 就使用这个异常类
  Printer();
  ~Printer();
  ...
private:
  static size_t numObjects;
  Printer(const Printer& rhs);           // 这里只能有一个printer，
                                         // 所以不允许拷贝
};                                  // （参见Effective C++ 条款27）
~~~

此法的核心思想就是使用 numObjects 跟踪 Pritner 对象存在的数量。当构造类时，它的值就增加，释放类时，它的值就减少。如果试图构造过多的 Printer 对象，就会抛出一个 TooManyObjects 类型的异常：

~~~cpp
// Obligatory definition of the class static
size_t Printer::numObjects = 0;
Printer::Printer()
{
  if (numObjects >= 1) {
    throw TooManyObjects();
  }
  继续运行正常的构造函数;
  ++numObjects;
}
Printer::~Printer()
{
  进行正常的析构函数处理;
  --numObjects;
}
~~~

这种限制建立对象数目的方法有两个较吸引人的优点。一个是它是直观的，每个人都能理解它的用途。另一个是很容易推广它的用途，可以允许建立对象最多的数量不是一，而是其它大于一的数字。

## 建立对象的环境

这种方法也有一个问题。假设我们一个特殊的打印机，是彩色打印机。这种打印机类有许多地方与普通的打印机类相同，所以我们从普通打印类继承下来：

~~~cpp
class ColorPrinter: public Printer {
  ...

};
~~~

现在假设我们系统有一个普通打印机和一个彩色打印机：

~~~cpp
Printer p;
ColorPrinter cp;
~~~

这两个定义会产生多少 Pritner 对象？答案是两个：一个是 p，一个是 cp。在运行时，当构造 cp 的基类部分时，会抛出 TooManyObjects 异常。对于许多程序员来说，这可不是他们所期望的事情。（设计时避免从其它的 concrete 类继承 concrete 类，就不会遇到这种问题。这种设计思想详见条款 [M33](./item-33.md)）。

当其它对象包含 Printer 对象时，会发生同样的问题：

~~~cpp
class CPFMachine {                           // 一种机器，可以复印，打印
private:                                     // 发传真。

  Printer p;                                 // 有打印能力
  FaxMachine f;                              // 有传真能力
  CopyMachine c;                             // 有复印能力

  ...

};

CPFMachine m1;                        // 运行正常

CPFMachine m2;                         // 抛出 TooManyObjects异常
~~~

问题是 Printer 对象能存在于三种不同的环境中：只有它们本身；作为其它派生类的基类；被嵌入在更大的对象里。存在这些不同环境极大地混淆了跟踪“存在对象的数目”的含义，因为你心目中的“对象的存在” 的含义与编译器不一致。

通常你仅会对允许对象本身存在的情况感兴趣，你希望限制这种实例（instantiation）的数量。如果你使用最初的 Printer 类示例的方法，就很容易进行这种限制，因为 Printer 构造函数是 private，（不存在 friend 声明）带有 private 构造函数的类不能作为基类使用，也不能嵌入到其它对象中。你不能从带有 private 构造函数的类派生出新类，这个事实导致产生了一种阻止派生类的通用方法，这种方法不需要和限制对象实例数量的方法一起使用。例如，你有一个类 FSA，表示一个 finite state automata(有限态自动机) 。（这种机器能用于很多环境下，比如用户界面设计），并假设你允许建立任意数量的对象，但是你想禁止从 FSA 派生出新类。（这样做的一个原因是表明在 FSA 中存在非虚析构函数。Effective `C++` 条款 14 解释了为什么基类通常需要虚拟析构函数，本书条款 [M24](./item-24.md) 解释了为什么没有虚函数的类比同等的具有虚函数的类要小。）如下所示，这样设计 FSA 可以满足你的这两点需求：

~~~cpp
class FSA {
public:
  // 伪构造函数
  static FSA * makeFSA();
  static FSA * makeFSA(const FSA& rhs);
  ...
private:
  FSA();
  FSA(const FSA& rhs);
  ...
};
FSA * FSA::makeFSA()
{ return new FSA(); }
FSA * FSA::makeFSA(const FSA& rhs)
{ return new FSA(rhs); }
~~~

不象 thePrinter 函数总是返回一个对象的引用（引用的对象是固定的），每个 makeFSA 的伪构造函数则是返回一个指向对象的指针（指向的对象都是惟一的，不相同的）。也就是说允许建立的 FSA 对象数量没有限制。

那好，不过每个伪构造函数都调用 new 这个事实暗示调用者必须记住调用 delete。否则就会发生资源泄漏。如果调用者希望退出生存空间时 delete 会被自动调用，他可以把 makeFSA 返回的指针存储在 auto\_ptr 中（参见条款 [M9](./item-09.md)）；当它们自己退出生存空间时，这种对象能自动地删除它们所指向的对象：

~~~cpp
// 间接调用缺省FSA构造函数
auto_ptr<FSA> pfsa1(FSA::makeFSA());
// indirectly call FSA copy constructor
auto_ptr<FSA> pfsa2(FSA::makeFSA(*pfsa1));
...                         // 象通常的指针一样使用pfsa1和pfsa2,
                           //不过不用操心删除它们。
~~~

## 允许对象来去自由

我们知道如何设计只允许建立一个实例的类，我们知道跟踪特定类的对象数量的工作是复杂的，因为在三种不同的环境中都可能调用对象的构造函数，我们知道消除对象计数中混乱现象的方法是把构造函数声明为 private。还有最后一点值得我们注意：使用 thePrinter 函数封装对单个对象的访问，以便把 Printer 对象的数量限制为一个，这样做的同时也会让我们在每一次运行程序时只能使用一个 Printer 对象。导致我们不能这样编写代码：

~~~cpp
建立 Printer 对象 p1;
使用 p1;
释放 p1;
建立Printer对象p2;
使用 p2;
释放 p2;
...
~~~

这种设计在同一时间里没有实例化多个 Printer 对象，而是在程序的不同部分使用了不同的 Printer 对象。不允许这样编写有些不合理。毕竟我们没有违反只能存在一个 printer 的约束。就没有办法使它合法化么？

当然有。我们必须把先前使用的对象计数的代码与刚才看到的伪构造函数代码合并在一起：

~~~cpp
class Printer {
public:
  class TooManyObjects{};
  // 伪构造函数
  static Printer * makePrinter();
~Printer();
  void submitJob(const PrintJob& job);
  void reset();
  void performSelfTest();
  ...
private:
  static size_t numObjects;
  Printer();
  Printer(const Printer& rhs);        //我们不定义这个函数
};                                    //因为不允许
                                       //进行拷贝
                                     // (参见Effective C++条款27)
// Obligatory definition of class static
size_t Printer::numObjects = 0;
Printer::Printer()
{
  if (numObjects >= 1) {
    throw TooManyObjects();
  }
  继续运行正常的构造函数;
  ++numObjects;
}
Printer * Printer::makePrinter()
{ return new Printer; }
~~~

当需要的对象过多时，会抛出异常，如果你认为这种方式给你的感觉是 unreasonably harsh，你可以让伪构造函数返回一个空指针。当然用户在使用之前应该进行检测。

除了用户必须调用伪构造函数，而不是真正的构造函数之外，它们使用 Printer 类就象使用其他类一样：

~~~cpp
Printer p1;                               // 错误! 缺省构造函数是private
Printer *p2 =
  Printer::makePrinter();                   // 正确, 间接调用缺省构造函数
Printer p3 = *p2;                          // 错误! 拷贝构造函数是private
p2->performSelfTest();                   // 所有其它的函数都可以
p2->reset();                             // 正常调用
...
delete p2;                                // 避免内存泄漏，如果
                                          // p2 是一个 auto_ptr，
                                          // 就不需要这步。
~~~

这种技术很容易推广到限制对象为任何数量上。我们只需把 hard-wired 常量值 1 改为根据某个类而确定的数量，然后消除拷贝对象的约束。例如，下面这个经过修改的 Printer 类的代码实现，最多允许 10 个 Printer 对象存在：

~~~cpp
class Printer {
public:
  class TooManyObjects{};
  // 伪构造函数
  static Printer * makePrinter();
  static Printer * makePrinter(const Printer& rhs);
  ...
private:
  static size_t numObjects;
  static const size_t maxObjects = 10;       // 见下面解释
  Printer();
  Printer(const Printer& rhs);
};
// Obligatory definitions of class statics
size_t Printer::numObjects = 0;
const size_t Printer::maxObjects;
Printer::Printer()
{
  if (numObjects >= maxObjects) {
    throw TooManyObjects();
  }
  ...
}
Printer::Printer(const Printer& rhs)
{
  if (numObjects >= maxObjects) {
    throw TooManyObjects();
  }
  ...
}
Printer * Printer::makePrinter()
{ return new Printer; }
Printer * Printer::makePrinter(const Printer& rhs)
{ return new Printer(rhs); }
~~~

如果你的编译器不能编译上述类中 `Printer::maxObjects` 的声明，这丝毫也不奇怪。特别是应该做好准备，编译器不能编译把 10 做为初值赋给这个变量这条语句。给 static const 成员（例如 int, char, enum 等等）确定初值的功能是最近才加入到 `C++` 中的，所以一些编译器还不允许这样编写。如果没有及时更新你的编译器，可以把 maxObjects 声明为在一个 private 内匿名枚举类型里的枚举元素，

~~~cpp
class Printer {
private:
  enum { maxObjects = 10 };                // 在类中,
  ...                                      // maxObjects为常量10
};
~~~

或者象 non-const static 成员一样初始化 static 常量：

~~~cpp
class Printer {
private:
  static const size_t maxObjects;            // 没有赋给初值
  ...
};
// 放在一个代码实现的文件中
const size_t Printer::maxObjects = 10;
~~~

后面这种方法与原来的方法有一样的效果，但是显示地确定初值能让其他程序员更容易理解。当你的编译器支持在类定义中给 const static 成员赋初值的功能时，你应该尽可能地利用这个功能。

## 一个具有对象计数功能的基类

把初始化静态成员撇在一边不说，上述的方法使用起来就像咒语一样灵验，但是另一方面它也有些繁琐。如果我们有大量像 Printer 需要限制实例数量的类，就必须一遍又一遍地编写一样的代码，每个类编写一次。这将会使大脑变得麻木。应该有一种方法能够自动处理这些事情。难道没有方法把实例计数的思想封装在一个类里吗？

我们很容易地能够编写一个具有实例计数功能的基类，然后让像 Printer 这样的类从该基类继承，而且我们能做得更好。我们使用一种方法封装全部的计数功能，不但封装维护实例计数器的函数，而且也封装实例计数器本身。（当我们在条款 [M29](./item-29.md) 中测试引用计数时，将看到需要同样的技术。有关这种设计的测试细节，参见我的文章 counting objects。）Printer 类的计数器是静态变量 numObjects，我们应该把变量放入实例计数类中。然而也需要确保每个进行实例计数的类都有一个相互隔离的计数器。使用计数类模板可以自动生成适当数量的计数器，因为我们能让计数器成为从模板中生成的类的静态成员：

~~~cpp
template<class BeingCounted>
class Counted {
public:
  class TooManyObjects{};                     // 用来抛出异常
  static int objectCount() { return numObjects; }
protected:
  Counted();
  Counted(const Counted& rhs);
  ~Counted() { --numObjects; }
private:
  static int numObjects;
  static const size_t maxObjects;
  void init();                                // 避免构造函数的
};                                            // 代码重复
template<class BeingCounted>
Counted<BeingCounted>::Counted()
{ init(); }
template<class BeingCounted>
Counted<BeingCounted>::Counted(const Counted<BeingCounted>&)
{ init(); }
template<class BeingCounted>
void Counted<BeingCounted>::init()
{
  if (numObjects >= maxObjects) throw TooManyObjects();
  ++numObjects;
}
~~~

从这个模板生成的类仅仅能被做为基类使用，因此构造函数和析构函数被声明为 protected。注意 private 成员函数 init 用来避免两个 Counted 构造函数的语句重复。

现在我们能修改 Printer 类，这样使用 Counted 模板：

~~~cpp
class Printer: private Counted<Printer> {
public:
  // 伪构造函数
  static Printer * makePrinter();
  static Printer * makePrinter(const Printer& rhs);
  ~Printer();
  void submitJob(const PrintJob& job);
  void reset();
  void performSelfTest();
  ...
  using Counted<Printer>::objectCount;     // 参见下面解释
  using Counted<Printer>::TooManyObjects;  // 参见下面解释
private:
  Printer();
  Printer(const Printer& rhs);
};
~~~

Printer 使用了 Counter 模板来跟踪存在多少 Printer 对象，坦率地说，除了 Printer 的编写者，没有人关心这个事实。它的实现细节最好是 private，这就是为什么这里使用 private 继承的原因（参见 Effective `C++` 条款 42）。另一种方法是在 Printer 和 `counted<Printer>` 之间使用 public 继承，但是我们必须给 Counted 类一个虚拟析构函数。（否则如果有人通过 `Counted<Printer>`\*指针删除一个 Printer 对象，我们就有导致对象行为不正确的风险——参见 Effective `C++` 条款 14。）条款 [M24](./item-24.md) 已经说得很明白了，在 Counted 中存在虚函数，几乎肯定影响从 Counted 继承下来的对象的大小和布局。我们不想引入这些额外的负担，所以使用 private 继承来避免这些负担。

Counted 所做的大部分工作对于 Printer 的用户来说都是隐藏的，但是这些用户可能很想知道有当前多少 Printer 对象存在。Counted 模板提供了 objectCount 函数，用来提供这种信息，但是因为我们使用 private 继承，这个函数在 Printer 类中成为了 private。为了恢复该函数的 public 访问权，我们使用 using 声明：

~~~cpp
class Printer: private Counted<Printer> {
public:
  ...
  using Counted<Printer>::objectCount; // 让这个函数对于Printer
                                       //是public
  ...
};
~~~

这样做是合乎语法规则的，但是如果你的编译器不支持命名空间，编译器就不允许这样做。如果这样的话，你应使用老式的访问权声明语法：

~~~cpp
class Printer: private Counted<Printer> {
public:
  ...
  Counted<Printer>::objectCount;       // 让objectCount
                                       // 在Printer中是public
  ...
};
~~~

这种更传统的语法与 uning 声明具有相同的含义。但是我们不赞成这样做。TooManyObjects 类应该也应用同样的方式来处理，因为 Printer 的客户端如果要捕获这种异常类型，它们必须有能力访问 TooManyObjects。当 Printer 继承 `Counted<Printer>` 时，它可以忘记有关对象计数的事情。编写 Printer 类时根本不用考虑对象计数，就好像有其他人会为它计数一样。Printer 的构造函数可以是这样的：

~~~cpp
Printer::Printer()
{
  进行正常的构造函数运行
}
~~~

这里有趣的不是你所见到的东西，而是你看不到的东西。不检测对象的数量就好像限制将被超过，执行完构造函数后也不增加存在对象的数目。所有这些现在都由 `Counted<Printer>` 的构造函数来处理，因为 `Counted<Printer>` 是 Printer 的基类，我们知道 `Counted<Printer>` 的构造函数总在 Printer 的前面被调用。如果建立过多的对象，`Counted<Printer>` 的构造函数就会抛出异常，甚至都没有调用 Printer 的构造函数。

最后还有一点需要注意，必须定义 Counted 内的静态成员。对于 numObjects 来说，这很容易——我们只需要在 Counted 的实现文件里定义它即可：

~~~cpp
template<class BeingCounted>                 // 定义numObjects
int Counted<BeingCounted>::numObjects;       // 自动把它初始化为0
~~~

对于 maxObjects 来说，则有一些技巧。我们应该把它初始化为什么值呢？如果你想允许建立 10 个 printer 对象，我们应该初始化 `Counted<Printer>`::maxObjects 为 10。另一方面如果我们向允许建立 16 个文件描述符对象 ， 我们应该初始化 `Counted<Printer>`::maxObjects 为 16。到底应该怎么做呢？

简单的方法就是什么也不做。我们不对 maxObject 进行初始化。而是让此类的客户端提供合适的初始化。Printer 的作者必须把这条语句加入到一个实现文件里：

~~~cpp
const size_t Counted<Printer>::maxObjects = 10;
~~~

同样 FileDescriptor 的作者也得加入这条语句：

~~~cpp
const size_t Counted<FileDescriptor>::maxObjects = 16;
~~~

如果这些作者忘了对 maxObjects 进行初始化，会发生什么情况呢？很简单：连接时会发生错误，因为 maxObjects 没有被定义。如果我们提供了充分的文档对 Counted 客户端说明了需求，他们会回去加上这个必须的初始化。
