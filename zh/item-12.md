# Item M12：理解“抛出一个异常”与“传递一个参数”或“调用一个虚函数”间的差异

从语法上看，在函数里声明参数与在 catch 子句中声明参数几乎没有什么差别：

~~~cpp
class Widget { ... };                 //一个类，具体是什么类
                                 // 在这里并不重要
void f1(Widget w);                    // 一些函数，其参数分别为
void f2(Widget& w);                   // Widget, Widget&,或
void f3(const Widget& w);             // Widget* 类型
void f4(Widget *pw);
void f5(const Widget *pw);
catch (Widget w) ...                  //一些catch 子句，用来
catch (Widget& w)   ...               //捕获异常，异常的类型为
catch (const Widget& w) ...           // Widget, Widget&, 或
catch (Widget *pw) ...                // Widget*
catch (const Widget *pw) ...
~~~

你因此可能会认为用 throw 抛出一个异常到 catch 子句中与通过函数调用传递一个参数两者基本相同。这里面确有一些相同点，但是他们也存在着巨大的差异。

让我们先从相同点谈起。你传递函数参数与异常的途径可以是传值、传递引用或传递指针，这是相同的。但是当你传递参数和异常时，系统所要完成的操作过程则是完全不同的。产生这个差异的原因是：你调用函数时，程序的控制权最终还会返回到函数的调用处，但是当你抛出一个异常时，控制权永远不会回到抛出异常的地方。

有这样一个函数，参数类型是 Widget，并抛出一个 Widget 类型的异常：

~~~cpp
// 一个函数，从流中读值到Widget中
istream operator>>(istream& s, Widget& w);
void passAndThrowWidget()
{
  Widget localWidget;
  cin >> localWidget;          //传递localWidget到 operator>>
  throw localWidget;           // 抛出localWidget异常
}
~~~

当传递 localWidget 到函数 `operator>>` 里，不用进行拷贝操作，而是把 `operator>>` 内的引用类型变量 w 指向 localWidget，任何对 w 的操作实际上都施加到 localWidget 上。这与抛出 localWidget 异常有很大不同。不论通过传值捕获异常还是通过引用捕获（不能通过指针捕获这个异常，因为类型不匹配）都将进行 lcalWidget 的拷贝操作，也就说传递到 catch 子句中的是 localWidget 的拷贝。必须这么做，因为当 localWidget 离开了生存空间后，其析构函数将被调用。如果把 localWidget 本身（而不是它的拷贝）传递给 catch 子句，这个子句接收到的只是一个被析构了的 Widget，一个 Widget 的“尸体”。这是无法使用的。因此 `C++` 规范要求被做为异常抛出的对象必须被复制。

即使被抛出的对象不会被释放，也会进行拷贝操作。例如如果 passAndThrowWidget 函数声明 localWidget 为静态变量（static），

~~~cpp
void passAndThrowWidget()
{
  static Widget localWidget;        // 现在是静态变量（static）;
                                    //一直存在至程序结束
  cin >> localWidget;               // 象以前那样运行
  throw localWidget;                // 仍将对localWidget
}                                   //进行拷贝操作
~~~

当抛出异常时仍将复制出 localWidget 的一个拷贝。这表示即使通过引用来捕获异常，也不能在 catch 块中修改 localWidget；仅仅能修改 localWidget 的拷贝。对异常对象进行强制复制拷贝，这个限制有助于我们理解参数传递与抛出异常的第二个差异：抛出异常运行速度比参数传递要慢。

当异常对象被拷贝时，拷贝操作是由对象的拷贝构造函数完成的。该拷贝构造函数是对象的静态类型（static type）所对应类的拷贝构造函数，而不是对象的动态类型（dynamic type）对应类的拷贝构造函数。比如以下这经过少许修改的 passAndThrowWidget：

~~~cpp
class Widget { ... };
class SpecialWidget: public Widget { ... };
void passAndThrowWidget()
{
  SpecialWidget localSpecialWidget;
  ...
  Widget& rw = localSpecialWidget;      // rw 引用SpecialWidget
  throw rw;                             //它抛出一个类型为Widget
                                        // 的异常
}
~~~

这里抛出的异常对象是 Widget，即使 rw 引用的是一个 SpecialWidget。因为 rw 的静态类型（static type）是 Widget，而不是 SpecialWidget。你的编译器根本没有注意到 rw 引用的是一个 SpecialWidget。编译器所注意的是 rw 的静态类型（static type）。这种行为可能与你所期待的不一样，但是这与在其他情况下 `C++` 中拷贝构造函数的行为是一致的。（不过有一种技术可以让你根据对象的动态类型 dynamic type 进行拷贝，参见条款 [M25](./item-25.md)）

异常是其它对象的拷贝，这个事实影响到你如何在 catch 块中再抛出一个异常。比如下面这两个 catch 块，乍一看好像一样：

~~~cpp
catch (Widget& w)                 // 捕获Widget异常
{
  ...                             // 处理异常
  throw;                          // 重新抛出异常，让它
}                                 // 继续传递
catch (Widget& w)                 // 捕获Widget异常
{
  ...                             // 处理异常
  throw w;                        // 传递被捕获异常的
}                                 // 拷贝
~~~

这两个 catch 块的差别在于第一个 catch 块中重新抛出的是当前捕获的异常，而第二个 catch 块中重新抛出的是当前捕获异常的一个新的拷贝。如果忽略生成额外拷贝的系统开销，这两种方法还有差异么？

当然有。第一个块中重新抛出的是当前异常（current exception）,无论它是什么类型。特别是如果这个异常开始就是做为 SpecialWidget 类型抛出的，那么第一个块中传递出去的还是 SpecialWidget 异常，即使 w 的静态类型（static type）是 Widget。这是因为重新抛出异常时没有进行拷贝操作。第二个 catch 块重新抛出的是新异常，类型总是 Widget，因为 w 的静态类型（static type）是 Widget。一般来说，你应该用 throw 来重新抛出当前的异常，因为这样不会改变被传递出去的异常类型，而且更有效率，因为不用生成一个新拷贝。（顺便说一句，异常生成的拷贝是一个临时对象。正如条款 19 解释的，临时对象能让编译器优化它的生存期（optimize it out of existence），不过我想你的编译器很难这么做，因为程序中很少发生异常，所以编译器厂商不会在这方面花大量的精力。）

让我们测试一下下面这三种用来捕获 Widget 异常的 catch 子句，异常是做为 `passAndThrowWidget` 抛出的：

~~~cpp
catch (Widget w) ...                // 通过传值捕获异常
catch (Widget& w) ...               // 通过传递引用捕获
                                // 异常
catch (const Widget& w) ...         //通过传递指向const的引用
                               //捕获异常
~~~

我们立刻注意到了传递参数与传递异常的另一个差异。一个被异常抛出的对象（刚才解释过，总是一个临时对象）可以通过普通的引用捕获；它不需要通过指向 const 对象的引用（reference-to-const）捕获。在函数调用中不允许转递一个临时对象到一个非 const 引用类型的参数里（参见条款 [M19](./item-19.md)），但是在异常中却被允许。

让我们先不管这个差异，回到异常对象拷贝的测试上来。我们知道当用传值的方式传递函数的参数，我们制造了被传递对象的一个拷贝（参见 Effective `C++` 条款 22），并把这个拷贝存储到函数的参数里。同样我们通过传值的方式传递一个异常时，也是这么做的。当我们这样声明一个 catch 子句时：

~~~cpp
catch (Widget w) ...                // 通过传值捕获
~~~

会建立两个被抛出对象的拷贝，一个是所有异常都必须建立的临时对象，第二个是把临时对象拷贝进 w 中（WQ 加注，重要：是两个！）。同样，当我们通过引用捕获异常时，

~~~cpp
catch (Widget& w) ...               // 通过引用捕获
catch (const Widget& w) ...         //也通过引用捕获
~~~

这仍旧会建立一个被抛出对象的拷贝：拷贝同样是一个临时对象。相反当我们通过引用传递函数参数时，没有进行对象拷贝。当抛出一个异常时，系统构造的（以后会析构掉）被抛出对象的拷贝数比以相同对象做为参数传递给函数时构造的拷贝数要多一个。

我们还没有讨论通过指针抛出异常的情况。不过，通过指针抛出异常与通过指针传递参数是相同的。不论哪种方法都是一个指针的拷贝被传递。但，你不能认为抛出的指针是一个指向局部对象的指针，因为当异常离开局部变量的生存空间时，该局部变量已经被释放。Catch 子句将获得一个指向已经不存在的对象的指针。这种行为在设计时应该予以避免。（WQ 加注，也就是说：必须是全局的或堆中的。）

对象从函数的调用处传递到函数参数里与从异常抛出点传递到 catch 子句里所采用的方法不同，这只是参数传递与异常传递的区别的一个方面；第二个差异是在函数调用者或抛出异常者与被调用者或异常捕获者之间的类型匹配的过程不同。比如在标准数学库（the standard math library）中 sqrt 函数：

~~~cpp
double sqrt(double);                 // from <cmath> or <math.h>
~~~

我们能这样计算一个整数的平方根，如下所示：

~~~cpp
int i;
double sqrtOfi = sqrt(i);
~~~

毫无疑问，`C++` 允许进行从 int 到 double 的隐式类型转换，所以在 sqrt 的调用中，i 被悄悄地转变为 double 类型，并且其返回值也是 double。（有关隐式类型转换的详细讨论参见条款 [M5](./item-05.md)）一般来说，catch 子句匹配异常类型时不会进行这样的转换。见下面的代码：

~~~cpp
void f(int value)
{
  try {
    if (someFunction()) {      // 如果 someFunction()返回
      throw value;             //真，抛出一个整形值
    ...
    }
  }
  catch (double d) {           // 只处理double类型的异常
    ...
  }
  ...
}
~~~

在 try 块中抛出的 int 异常不会被处理 double 异常的 catch 子句捕获。该子句只能捕获类型真真正正为 double 的异常，不进行类型转换。因此如果要想捕获 int 异常，必须使用带有 int 或 int&amp;参数的 catch 子句。

不过在 catch 子句中进行异常匹配时可以进行两种类型转换。第一种是继承类与基类间的转换。一个用来捕获基类的 catch 子句也可以处理派生类类型的异常。例如在标准 `C++` 库（STL）定义的异常类层次中的诊断部分（diagnostics portion）(参见 Effective `C++` 条款 49)。

捕获 runtime\_errors 异常的 Catch 子句可以捕获 range\_error 类型和 overflow\_error 类型的异常；可以接收根类 exception 异常的 catch 子句能捕获其任意派生类异常。

这种派生类与基类（inheritance\_based）间的异常类型转换可以作用于数值、引用以及指针上：

~~~cpp
catch (runtime_error) ...               // can catch errors of type
catch (runtime_error&) ...              // runtime_error,
catch (const runtime_error&) ...        // range_error, or
                                 // overflow_error
catch (runtime_error*) ...              // can catch errors of type
catch (const runtime_error*) ...        // runtime_error*,
                                        // range_error*, or
                                        // overflow_error*
~~~

第二种是允许从一个类型化指针（typed pointer）转变成无类型指针（untyped pointer），所以带有 const void\* 指针的 catch 子句能捕获任何类型的指针类型异常：

~~~cpp
catch (const void*) ...                 //捕获任何指针类型异常
~~~

传递参数和传递异常间最后一点差别是 catch 子句匹配顺序总是取决于它们在程序中出现的顺序。因此一个派生类异常可能被处理其基类异常的 catch 子句捕获，即使同时存在有能直接处理该派生类异常的 catch 子句，与相同的 try 块相对应。例如：

~~~cpp
try {
  ...
}
catch (logic_error& ex) {              // 这个catch块 将捕获
  ...                                  // 所有的logic_error
}                                      // 异常, 包括它的派生类

catch (invalid_argument& ex) {         // 这个块永远不会被执行
  ...                                  //因为所有的
}                                      // invalid_argument
                                       // 异常 都被上面的
                                       // catch子句捕获。
~~~

与上面这种行为相反，当你调用一个虚拟函数时，被调用的函数位于与发出函数调用的对象的动态类型（dynamic type）最相近的类里。你可以这样说虚拟函数采用最优适合法，而异常处理采用的是最先适合法。如果一个处理派生类异常的 catch 子句位于处理基类异常的 catch 子句后面，编译器会发出警告。（因为这样的代码在 `C++` 里通常是不合法的。）不过你最好做好预先防范：不要把处理基类异常的 catch 子句放在处理派生类异常的 catch 子句的前面。象上面那个例子，应该这样去写：

~~~cpp
try {
  ...
}
catch (invalid_argument& ex) {          // 处理 invalid_argument
  ...                                   //异常
}
catch (logic_error& ex) {               // 处理所有其它的
  ...                                   // logic_errors异常
}
~~~

综上所述，把一个对象传递给函数或一个对象调用虚拟函数与把一个对象做为异常抛出，这之间有三个主要区别。第一、异常对象在传递时总被进行拷贝；当通过传值方式捕获时，异常对象被拷贝了两次。对象做为参数传递给函数时不一定需要被拷贝。第二、对象做为异常被抛出与做为参数传递给函数相比，前者类型转换比后者要少（前者只有两种转换形式）。最后一点，catch 子句进行异常类型匹配的顺序是它们在源代码中出现的顺序，第一个类型匹配成功的 catch 将被用来执行。当一个对象调用一个虚拟函数时，被选择的函数位于与对象类型匹配最佳的类里，即使该类不是在源代码的最前头。
