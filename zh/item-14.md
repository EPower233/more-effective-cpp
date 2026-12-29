# Item M14：审慎使用异常规格(exception specifications)

毫无疑问，异常规格是一个引人注目的特性。它使得代码更容易理解，因为它明确地描述了一个函数可以抛出什么样的异常。但是它不只是一个有趣的注释。编译器在编译时有时能够检测到异常规格的不一致。而且如果一个函数抛出一个不在异常规格范围里的异常，系统在运行时能够检测出这个错误，然后一个特殊函数 unexpected 将被自动地调用。异常规格既可以做为一个指导性文档同时也是异常使用的强制约束机制，它好像有着很诱人的外表。

不过在通常情况下，美貌只是一层皮，外表的美丽并不代表其内在的素质。函数 unexpected 缺省的行为是调用函数 terminate，而 terminate 缺省的行为是调用函数 abort，所以一个违反异常规格的程序其缺省的行为就是 halt（停止运行）。在激活的栈中的局部变量没有被释放，因为 abort 在关闭程序时不进行这样的清除操作。对异常规格的触犯变成了一场并不应该发生的灾难。

不幸的是，我们很容易就能够编写出导致发生这种灾难的函数。编译器仅仅部分地检测异常的使用是否与异常规格保持一致。一个函数调用了另一个函数，并且后者可能抛出一个违反前者异常规格的异常，（A 函数调用 B 函数，但因为 B 函数可能抛出一个不在 A 函数异常规格之内的异常，所以这个函数调用就违反了 A 函数的异常规格译者注）编译器不对此种情况进行检测，并且语言标准也禁止编译器拒绝这种调用方式（尽管可以显示警告信息）。

例如函数 f1 没有声明异常规格，这样的函数就可以抛出任意种类的异常：

~~~cpp
extern void f1();                  // 可以抛出任意的异常
~~~

假设有一个函数 f2 通过它的异常规格来声明其只能抛出 int 类型的异常：

~~~cpp
void f2() throw(int);
~~~

f2 调用 f1 是非常合法的，即使 f1 可能抛出一个违反 f2 异常规格的异常：

~~~cpp
void f2() throw(int)
{
  ...
  f1();                  // 即使f1可能抛出不是int类型的
                         //异常，这也是合法的。
  ...
}
~~~

当带有异常规格的新代码与没有异常规格的老代码整合在一起工作时，这种灵活性就显得很重要。

因为你的编译器允许你调用一个函数，其抛出的异常与发出调用的函数的异常规格不一致，并且这样的调用可能导致你的程序执行被终止，所以在编写软件时应该采取措施把这种不一致减小到最少。一种好方法是避免在带有类型参数的模板内使用异常规格。例如下面这种模板，它好像不能抛出任何异常：

~~~cpp
// a poorly designed template wrt exception specifications
template<class T>
bool operator==(const T& lhs, const T& rhs) throw()
{
  return &lhs == &rhs;
}
~~~

这个模板为所有类型定义了一个操作符函数 `operator==`。对于任意一对类型相同的对象，如果对象有一样的地址，该函数返回 true，否则返回 false。

这个模板包含的异常规格表示模板生成的函数不能抛出异常。但是事实可能不会这样，因为 opertor&amp;(地址操作符,参见 Effective `C++` 条款 45)能被一些类型对象重载。如果被重载的话，当调用从 `operator==`函数内部调用 opertor&amp;时，opertor&amp;可能会抛出一个异常，这样就违反了我们的异常规格，使得程序控制跳转到 unexpected。

上述的例子是一种更一般问题的特例，这个更一般问题也就是没有办法知道某种模板类型参数抛出什么样的异常。我们几乎不可能为一个模板提供一个有意义的异常规格。因为模板总是采用不同的方法使用类型参数。解决方法只能是模板和异常规格不要混合使用。

能够避免调用 unexpected 函数的第二个方法是如果在一个函数内调用其它没有异常规格的函数时应该去除这个函数的异常规格。这很容易理解，但是实际中容易被忽略。比如允许用户注册一个回调函数：

~~~cpp
// 一个window系统回调函数指针
//当一个window系统事件发生时
typedef void (*CallBackPtr)(int eventXLocation,
                            int eventYLocation,
                            void *dataToPassBack);
//window系统类，含有回调函数指针，
//该回调函数能被window系统客户注册
class CallBack {
public:
  CallBack(CallBackPtr fPtr, void *dataToPassBack)
  : func(fPtr), data(dataToPassBack) {}
  void makeCallBack(int eventXLocation,
                    int eventYLocation) const throw();
private:
  CallBackPtr func;               // function to call when
                                  // callback is made
   void *data;                    // data to pass to callback
};                                // function
// 为了实现回调函数，我们调用注册函数，
//事件的作标与注册数据做为函数参数。
void CallBack::makeCallBack(int eventXLocation,
                            int eventYLocation) const throw()
{
  func(eventXLocation, eventYLocation, data);
}
~~~

这里在 makeCallBack 内调用 func，要冒违反异常规格的风险，因为无法知道 func 会抛出什么类型的异常。

通过在程序在 CallBackPtr typedef 中采用更严格的异常规格来解决问题：

~~~cpp
typedef void (*CallBackPtr)(int eventXLocation,
                            int eventYLocation,
                            void *dataToPassBack) throw();
~~~

这样定义 typedef 后，如果注册一个可能会抛出异常的 callback 函数将是非法的：

~~~cpp
// 一个没有异常规格的回调函数
void callBackFcn1(int eventXLocation, int eventYLocation,
                  void *dataToPassBack);
void *callBackData;
...
CallBack c1(callBackFcn1, callBackData);
                               //错误！callBackFcn1可能
                               // 抛出异常
//带有异常规格的回调函数
void callBackFcn2(int eventXLocation,
                  int eventYLocation,
                  void *dataToPassBack) throw();
CallBack c2(callBackFcn2, callBackData);
                               // 正确，callBackFcn2
                               // 没有异常规格
~~~

传递函数指针时进行这种异常规格的检查，是语言的较新的特性，所以有可能你的编译器不支持这个特性。如果它们不支持，那就依靠你自己来确保不能犯这种错误。

避免调用 unexpected 的第三个方法是处理系统本身抛出的异常。这些异常中最常见的是 bad\_alloc，当内存分配失败时它被 operator new 和 operator new\[\]抛出（参见条款 [M8](./item-08.md)）。如果你在函数里使用 new 操作符（还参见条款 [M8](./item-08.md)），你必须为函数可能遇到 bad\_alloc 异常作好准备。

现在常说预防胜于治疗（即：做任何事都要未雨绸缪译者注），但是有时却是预防困难而治疗容易。也就是说有时直接处理 unexpected 异常比防止它们被抛出要简单。例如你正在编写一个软件，精确地使用了异常规格，但是你必须从没有使用异常规格的程序库中调用函数，要防止抛出 unexpected 异常是不现实的，因为这需要改变程序库中的代码。

虽然防止抛出 unexpected 异常是不现实的，但是 `C++` 允许你用其它不同的异常类型替换 unexpected 异常，你能够利用这个特性。例如你希望所有的 unexpected 异常都被替换为 UnexpectedException 对象。你能这样编写代码：

~~~cpp
class UnexpectedException {};          // 所有的unexpected异常对象被
                                       //替换为这种类型对象
void convertUnexpected()               // 如果一个unexpected异常被
{                                      // 抛出，这个函数被调用
  throw UnexpectedException();
}
~~~

通过用 convertUnexpected 函数替换缺省的 unexpected 函数，来使上述代码开始运行。：

~~~cpp
set_unexpected(convertUnexpected);
~~~

当你这么做了以后，一个 unexpected 异常将触发调用 convertUnexpected 函数。Unexpected 异常被一种 UnexpectedException 新异常类型替换。如果被违反的异常规格包含 UnexpectedException 异常，那么异常传递将继续下去，好像异常规格总是得到满足。（如果异常规格没有包含 UnexpectedException，terminate 将被调用，就好像你没有替换 unexpected 一样）

另一种把 unexpected 异常转变成知名类型的方法是替换 unexpected 函数，让其重新抛出当前异常，这样异常将被替换为 bad\_exception。你可以这样编写：

~~~cpp
void convertUnexpected()          // 如果一个unexpected异常被
{                                 //抛出，这个函数被调用
  throw;                          // 它只是重新抛出当前
}                                 // 异常
set_unexpected(convertUnexpected);
                                  // 安装 convertUnexpected
                                  // 做为unexpected
                                  // 的替代品
~~~

如果这么做，你应该在所有的异常规格里包含 bad\_exception（或它的基类，标准类 exception）。你将不必再担心如果遇到 unexpected 异常会导致程序运行终止。任何不听话的异常都将被替换为 bad\_exception，这个异常代替原来的异常继续传递。

到现在你应该理解异常规格能导致大量的麻烦。编译器仅仅能部分地检测它们的使用是否一致，在模板中使用它们会有问题，一不注意它们就很容易被违反，并且在缺省的情况下它们被违反时会导致程序终止运行。异常规格还有一个缺点就是它们能导致 unexpected 被触发，即使一个 high-level 调用者准备处理被抛出的异常，比如下面这个几乎一字不差地来自从条款 [M11](./item-11.md) 例子：

~~~cpp
class Session {                  // for modeling online
public:                          // sessions
  ~Session();
  ...
private:
  static void logDestruction(Session *objAddr) throw();
};
Session::~Session()
{
  try {
    logDestruction(this);
  }
  catch (...) {  }
}
~~~

session 的析构函数调用 logDestruction 记录有关 session 对象被释放的信息，它明确地要捕获从 logDestruction 抛出的所有异常。但是 logDestruction 的异常规格表示其不抛出任何异常。现在假设被 logDestruction 调用的函数抛出了一个异常，而 logDestruction 没有捕获。我们不会期望发生这样的事情，但正如我们所见，很容易就会写出违反异常规格的代码。当这个异常通过 logDestruction 传递出来，unexpected 将被调用，缺省情况下将导致程序终止执行。这是一个正确的行为，但这是 session 析构函数的作者所希望的行为么？作者想处理所有可能的异常，所以好像不应该不给 session 析构函数里的 catch 块执行的机会就终止程序。如果 logDestruction 没有异常规格，这种事情就不会发生（一种防止的方法是如上所描述的那样替换 unexpected）。

以全面的角度去看待异常规格是非常重要的。它们提供了优秀的文档来说明一个函数抛出异常的种类，并且在违反它的情况下，会有可怕的结果，程序被立即终止，在缺省时它们会这么做。同时编译器只会部分地检测它们的一致性，所以他们很容易被不经意地违反。而且他们会阻止 high-level 异常处理器来处理 unexpected 异常，即使这些异常处理器知道如何去做。

综上所述，异常规格是一个应被审慎使用的特性。在把它们加入到你的函数之前，应考虑它们所带来的行为是否就是你所希望的行为。
