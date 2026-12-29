# Item M17：考虑使用lazy evaluation（懒惰计算法）

从效率的观点来看，最佳的计算就是根本不计算，那好，不过如果你根本就不用进行计算的话，为什么还在程序开始处加入代码进行计算呢?并且如果你不需要进行计算，那么如何必须执行这些代码呢？

关键是要懒惰。

还记得么？当你还是一个孩子时，你的父母叫你整理房间。你如果象我一样，就会说“好的“，然后继续做你自己的事情。你不会去整理自己的房间。在你心里整理房间被排在了最后的位置，实际上直到你听见父母下到门厅来查看你的房间是否已被整理时，你才会猛跑进自己的房间里并用最快的速度开始整理。如果你走运，你父母可能不会来检查你的房间，那样的话你就能根本不用整理房间了。

同样的延迟策略也适用于具有五年工龄的 `C++` 程序员的工作上。在计算机科学中，我们尊称这样的延迟为 lazy evaluation（懒惰计算法）。当你使用了 lazy evaluation 后，采用此种方法的类将推迟计算工作直到系统需要这些计算的结果。如果不需要结果，将不用进行计算，软件的客户和你的父母一样，不会那么聪明。

也许你想知道我说的这些到底是什么意思。也许举一个例子可以帮助你理解。lazy evaluation 广泛适用于各种应用领域，所以我将分四个部分讲述。

## 引用计数

~~~cpp
class String { ... };            // 一个string 类 (the standard
                                // string type may be implemented
                                // as described below, but it
                                // doesn't have to be)
String s1 = "Hello";
String s2 = s1;  // 调用 string 拷贝构造函数
~~~

通常 string 拷贝构造函数让 s2 被 s1 初始化后，s1 和 s2 都有自己的”Hello”拷贝。这种拷贝构造函数会引起较大的开销，因为要制作 s1 值的拷贝，并把值赋给 s2，这通常需要用 new 操作符分配堆内存(参见条款 8)，需要调用 strcpy 函数拷贝 s1 内的数据到 s2。这是一个 eager evaluation（热情计算）：只因为到 string 拷贝构造函数，就要制作 s1 值的拷贝并把它赋给 s2。然而这时的 s2 并不需要这个值的拷贝，因为 s2 没有被使用。

懒惰能就是少工作。不应该赋给 s2 一个 s1 的拷贝，而是让 s2 与 s1 共享一个值。我们只须做一些记录以便知道谁在共享什么，就能够省掉调用 new 和拷贝字符的开销。事实上 s1 和 s2 共享一个数据结构，这对于 client 来说是透明的，对于下面的例子来说，这没有什么差别，因为它们只是读数据：

~~~cpp
cout << s1;                              // 读s1的值
cout << s1 + s2;                         // 读s1和s2的值
~~~

仅仅当这个或那个 string 的值被修改时，共享同一个值的方法才会造成差异。仅仅修改一个 string 的值，而不是两个都被修改，这一点是极为重要的。例如这条语句：

~~~cpp
s2.convertToUpperCase();
~~~

这是至关紧要的，仅仅修改 s2 的值，而不是连 s1 的值一块修改。

为了这样执行语句，string 的 convertToUpperCase 函数应该制作 s2 值的一个拷贝，在修改前把这个私有的值赋给 s2。在 convertToUpperCase 内部，我们不能再懒惰了：必须为 s2（共享的）值制作拷贝以让 s2 自己使用。另一方面，如果不修改 s2，我们就不用制作它自己值的拷贝。继续保持共享值直到程序退出。如果我们很幸运，s2 不会被修改，这种情况下我们永远也不会为赋给它独立的值耗费精力。

这种共享值方法的实现细节（包括所有的代码）在条款 [M29](./item-29.md) 中被提供，但是其蕴含的原则就是 lazy evaluation：除非你确实需要，不去为任何东西制作拷贝。我们应该是懒惰的，只要可能就共享使用其它值。在一些应用领域，你经常可以这么做。

## 区别对待读取和写入

继续讨论上面的 reference-counting string 对象。来看看使用 lazy evaluation 的第二种方法。考虑这样的代码：

~~~cpp
String s = "Homer's Iliad";            // 假设是一个
                                      // reference-counted string
...
cout << s[3];                         // 调用 operator[] 读取s[3]
s[3] = 'x';                           // 调用 operator[] 写入 s[3]
~~~

首先调用 `operator[]`用来读取 string 的部分值，但是第二次调用该函数是为了完成写操作。我们应能够区别对待读调用和写调用，因为读取 reference-counted string 是很容易的，而写入这个 string 则需要在写入前对该 string 值制作一个新拷贝。

我们陷入了困难之中。为了能够这样做，需要在 `operator[]`里采取不同的措施（根据是为了完成读取操作而调用该函数还是为了完成写入操作而调用该函数）。我们如果判断调用 `operator[]`的 context 是读取操作还是写入操作呢？残酷的事实是我们不可能判断出来。通过使用 lazy evaluation 和条款 [M30](./item-30.md) 中讲述的 proxy class，我们可以推迟做出是读操作还是写操作的决定，直到我们能判断出正确的答案。

## Lazy Fetching（懒惰提取）

第三个 lazy evaluation 的例子，假设你的程序使用了一些包含许多字段的大型对象。这些对象的生存期超越了程序运行期，所以它们必须被存储在数据库里。每一个对都有一个唯一的对象标识符，用来从数据库中重新获得对象：

~~~cpp
class LargeObject {                        // 大型持久对象
public:
  LargeObject(ObjectID id);                // 从磁盘中恢复对象
  const string& field1() const;            // field 1的值
  int field2() const;                      // field 2的值
  double field3() const;                   // ...
  const string& field4() const;
  const string& field5() const;
  ...
};
~~~

现在考虑一下从磁盘中恢复 LargeObject 的开销：

~~~cpp
void restoreAndProcessObject(ObjectID id)
{
  LargeObject object(id);                  // 恢复对象
  ...
}
~~~

因为 LargeObject 对象实例很大，为这样的对象获取所有的数据，数据库的操作的开销将非常大，特别是如果从远程数据库中获取数据和通过网络发送数据时。而在这种情况下，不需要读去所有数据。例如，考虑这样一个程序：

~~~cpp
void restoreAndProcessObject(ObjectID id)
{
  LargeObject object(id);
  if (object.field2() == 0) {
    cout << "Object " << id << ": null field2.\n";
  }
}
~~~

这里仅仅需要 filed2 的值，所以为获取其它字段而付出的努力都是浪费。

当 LargeObject 对象被建立时，不从磁盘上读取所有的数据，这样懒惰法解决了这个问题。不过这时建立的仅是一个对象“壳”，当需要某个数据时，这个数据才被从数据库中取回。这种“demand-paged”对象初始化的实现方法是:

~~~cpp
class LargeObject {
public:
  LargeObject(ObjectID id);
  const string& field1() const;
  int field2() const;
  double field3() const;
  const string& field4() const;
  ...
private:
  ObjectID oid;
  mutable string *field1Value;               //参见下面有关
  mutable int *field2Value;                  // "mutable"的讨论
  mutable double *field3Value;
  mutable string *field4Value;
  ...
};
LargeObject::LargeObject(ObjectID id)
: oid(id), field1Value(0), field2Value(0), field3Value(0), ...
{}
const string& LargeObject::field1() const
{
  if (field1Value == 0) {
    从数据库中为 field1 读取数据，使
    field1Value 指向这个值;
  }
  return *field1Value;
}
~~~

对象中每个字段都用一个指向数据的指针来表示，LargeObject 构造函数把每个指针初始化为空。这些空指针表示字段还没有从数据库中读取数值。每个 LargeObject 成员函数在访问字段指针所指向的数据之前必须字段指针检查的状态。如果指针为空，在对数据进行操作之前必须从数据库中读取对应的数据。

实现 Lazy Fetching 时，你面临着一个问题：在任何成员函数里都有可能需要初始化空指针使其指向真实的数据，包括在 const 成员函数里，例如 field1。然而当你试图在 const 成员函数里修改数据时，编译器会出现问题。最好的方法是声明字段指针为 mutable，这表示在任何函数里它们都能被修改，甚至在 const 成员函数里（参见 Effective `C++` 条款 21）。这就是为什么在 LargeObject 里把字段声明为 mutable。

关键字 mutalbe 是一个比较新的 `C++` 特性，所以你用的编译器可能不支持它。如果是这样，你需要找到另一种方法让编译器允许你在 const 成员函数里修改数据成员。一种方法叫做“fake this”（伪造 this 指针）,你建立一个指向 non-const 指针，指向的对象与 this 指针一样。当你想修改数据成员时，你通过“fake this”访问它：

~~~cpp
class LargeObject {
public:
  const string& field1() const;              // 没有变化
  ...

private:
  string *field1Value;                       // 不声明为 mutable
  ...                                        // 因为老的编译器不
};                                           // 支持它

const string& LargeObject::field1() const
{
  // 声明指针, fakeThis, 其与this指向同样的对象
  // 但是已经去掉了对象的常量属性
  LargeObject * const fakeThis =
    const_cast<LargeObject* const>(this);
  if (field1Value == 0) {
    fakeThis->field1Value =                  // 这赋值是正确的,
      the appropriate data                   // 因为fakeThis指向的
      from the database;                     //对象不是const
  }
  return *field1Value;
}
~~~

这个函数使用了 `const_cast`(参见条款 2)，去除了\*this 的 const 属性。如果你的编译器不支持 cosnt\_cast，你可以使用老式 C 风格的 cast：

~~~cpp
// 使用老式的cast，来模仿mutable
const string& LargeObject::field1() const
{
  LargeObject * const fakeThis = (LargeObject* const)this;
  ...                                        // as above
}
~~~

再来看 LargeObject 里的指针，必须把这些指针都初始化为空，然后每次使用它们时都必须进行测试，这是令人厌烦的而且容易导致错误发生。幸运的是使用 smart(灵巧)指针可以自动地完成这种苦差使，具体内容可以参见条款 [M28](./item-28.md)。如果在 LargeObject 里使用 smart 指针，你也将发现不再需要用 mutalbe 声明指针。这只是暂时的，因为当你实现 smart 指针类时你最终会碰到 mutalbe。

## Lazy Expression Evaluation(懒惰表达式计算)

有关 lazy evaluation 的最后一个例子来自于数字程序。考虑这样的代码：

~~~cpp
template<class T>
class Matrix { ... };                         // for homogeneous matrices
Matrix<int> m1(1000, 1000);                   // 一个 1000 ＊ 1000 的矩阵
Matrix<int> m2(1000, 1000);                   // 同上
...
Matrix<int> m3 = m1 + m2;                     // m1＋m2
~~~

通常 operator 的实现使用 eagar evaluation：在这种情况下，它会计算和返回 m1 与 m2 的和。这个计算量相当大（1000000 次加法运算），当然系统也会分配内存来存储这些值。

lazy evaluation 方法说这样做工作太多，所以还是不要去做。而是应该建立一个数据结构来表示 m3 的值是 m1 与 m2 的和，在用一个 enum 表示它们间是加法操作。很明显，建立这个数据结构比 m1 与 m2 相加要快许多，也能够节省大量的内存。

考虑程序后面这部分内容，在使用 m3 之前，代码执行如下：

~~~cpp
Matrix<int> m4(1000, 1000);
...                                           // 赋给m4一些值
m3 = m4 * m1;
~~~

现在我们可以忘掉 m3 是 m1 与 m2 的和（因此节省了计算的开销），在这里我们应该记住 m3 是 m4 与 m1 运算的结果。不必说，我们不用进行乘法运算。因为我们是懒惰的，还记得么？

这个例子看上去有些做作，因为一个好的程序员不会这样写程序：计算两个矩阵的和而不去用它们，但是它实际上又不象看上去的那么做作。虽然好程序员不会进行不需要的计算，但是在维护中程序员修改了程序的路径，使得以前有用的计算变得没有了作用，这种情况是常见的。通过定义使用前才进行计算的对象可以减少这种情况发生的可能性（参见 Effective `C++` 条款 32），不过这个问题偶尔仍然会出现。

但是如果这就是使用 lazy evaluation 唯一的时机，那就太不值得了。一个更常见的应用领域是当我们仅仅需要计算结果的一部分时。例如假设我们初始化 m3 的值为 m1 和 m2 的和，然后象这样使用 m3：

~~~cpp
cout << m3[4];                                // 打印m3的第四行
~~~

很明显，我们不能再懒惰了，应该计算 m3 的第四行值。但是我们也不能雄心过大，我们没有理由计算 m3 第四行以外的结果；m3 其余的部分仍旧保持未计算的状态直到确实需要它们的值。很走运，我们一直不需要。

我们怎么可能这么走运呢？矩阵计算领域的经验显示这种可能性很大。实际上 lazy evaluation 就存在于 APL 语言中。APL 是在 1960 年代发展起来语言，能够进行基于矩阵的交互式的运算。那时侯运行它的计算机的运算能力还没有现在微波炉里的芯片高，APL 表面上能够进行进行矩阵的加、乘，甚至能够快速地与大矩阵相除！它的技巧就是 lazy evaluation。这个技巧通常是有效的，因为一般 APL 的用户加、乘或除以矩阵不是因为他们需要整个矩阵的值，而是仅仅需要其一小部分的值。APL 使用 lazy evaluation 来拖延它们的计算直到确切地知道需要矩阵哪一部分的结果，然后仅仅计算这一部分。实际上，这能允许用户在一台根本不能完成 eager evaluation 的计算机上交互式地完成大量的计算。现在计算机速度很快，但是数据集也更大，用户也更缺乏耐心，所以很多现在的矩阵库程序仍旧使用 lazy evaluation。

公正地讲，懒惰有时也会失败。如果这样使用 m3：

~~~cpp
cout << m3;                                  // 打印m3所有的值
~~~

一切都完了，我们必须计算 m3 的全部数值。同样如果修改 m3 所依赖的任一个矩阵，我们也必须立即计算：

~~~cpp
m3 = m1 + m2;                                // 记住m3是m1与m2的和
                                             //
m1 = m4;                                     // 现在m3是m2与m1的旧值之和！
                                             //
~~~

这里我们我们必须采取措施确保赋值给 m1 以后不会改变 m3。在 `Matrix<int>` 赋值操作符里，我们能够在改变 m1 之前捕获 m3 的值，或者我们可以给 m1 的旧值制作一个拷贝让 m3 依赖于这个拷贝计算，我们必须采取措施确保 m1 被赋值以后 m3 的值保持不变。其它可能会修改矩阵的函数都必须用同样的方式处理。

因为需要存储两个值之间的依赖关系，维护存储值、依赖关系或上述两者，重载操作符例如赋值符、拷贝操作和加法操作，所以 lazy evaluation 在数字领域应用得很多。另一方面运行程序时它经常节省大量的时间和空间。

## 总结

以上这四个例子展示了 lazy evaluation 在各个领域都是有用的：能避免不需要的对象拷贝，通过使用 `operator[]`区分出读操作，避免不需要的数据库读取操作，避免不需要的数字操作。但是它并不总是有用。就好象如果你的父母总是来检查你的房间，那么拖延整理房间将不会减少你的工作量。实际上，如果你的计算都是重要的，lazy evaluation 可能会减慢速度并增加内存的使用，因为除了进行所有的计算以外，你还必须维护数据结构让 lazy evaluation 尽可能地在第一时间运行。在某些情况下要求软件进行原来可以避免的计算，这时 lazy evaluation 才是有用的。

lazy evaluation 对于 `C++` 来说没有什么特殊的东西。这个技术能被运用于各种语言里，几种语言例如著名的 APL、dialects of Lisp（事实上所有的数据流语言）都把这种思想做为语言的一个基本部分。然而主流程序设计语言采用的是 eager evaluation，`C++` 是主流语言。不过 `C++` 特别适合用户实现 lazy evaluation，因为它对封装的支持使得能在类里加入 lazy evaluation，而根本不用让类的使用者知道。

再看一下上述例子中的代码片段，你就能知道采用 eager 还是 lazy evaluation，在类提供的接口中并没有半点差别。这就是说我们可以直接用 eager evaluation 方法来实现一个类，但是如果你用通过 profiler 调查（参见条款 [M16](./item-16.md)）显示出类实现有一个性能瓶颈，就可以用使用 lazy evaluation 的类实现来替代它（参见 Effective `C++` 条款 34）。对于使用者来说所改变的仅是性能的提高（重新编译和链接后）。这是使用者喜欢的软件升级方式，它使你完全可以为懒惰而骄傲。
