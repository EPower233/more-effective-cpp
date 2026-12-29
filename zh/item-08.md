# Item M8：理解各种不同含义的new和delete

人们有时好像喜欢故意使 `C++` 语言的术语难以理解。比如说 new 操作符（new operator）和 new 操作（operator new）的区别。

当你写这样的代码：

~~~cpp
string *ps = new string("Memory Management");
~~~

你使用的 new 是 new 操作符。这个操作符就象 sizeof 一样是语言内置的，你不能改变它的含义，它的功能总是一样的。它要完成的功能分成两部分。第一部分是分配足够的内存以便容纳所需类型的对象。第二部分是它调用构造函数初始化内存中的对象。new 操作符总是做这两件事情，你不能以任何方式改变它的行为。

你所能改变的是如何为对象分配内存。new 操作符调用一个函数来完成必需的内存分配，你能够重写或重载这个函数来改变它的行为。new 操作符为分配内存所调用函数的名字是 operator new。

函数 operator new 通常这样声明：

~~~cpp
void * operator new(size_t size);
~~~

返回值类型是 void\*，因为这个函数返回一个未经处理（raw）的指针，未初始化的内存。（如果你喜欢，你能写一种 operator new 函数，在返回一个指针之前能够初始化内存以存储一些数值，但是一般不这么做。）参数 size\_t 确定分配多少内存。你能增加额外的参数重载函数 operator new，但是第一个参数类型必须是 size\_t。（有关 operator new 更多的信息参见 Effective `C++` 条款 8 至条款 10。）

你一般不会直接调用 operator new，但是一旦这么做，你可以象调用其它函数一样调用它：

~~~cpp
void *rawMemory = operator new(sizeof(string));
~~~

操作符 operator new 将返回一个指针，指向一块足够容纳一个 string 类型对象的内存。

就象 malloc 一样，operator new 的职责只是分配内存。它对构造函数一无所知。operator new 所了解的是内存分配。把 operator new 返回的未经处理的指针传递给一个对象是 new 操作符的工作。当你的编译器遇见这样的语句：

~~~cpp
string *ps = new string("Memory Management");
~~~

它生成的代码或多或少与下面的代码相似（更多的细节见 Effective `C++` 条款 8 和条款 10，还有我的文章 Counting object 里的注释。）：

~~~cpp
void *memory =                              // 得到未经处理的内存
  operator new(sizeof(string));             // 为String对象
call string::string("Memory Management")    //初始化
on *memory;                                 // 内存中
                                            // 的对象
string *ps =                                // 是ps指针指向
  static_cast<string*>(memory);             // 新的对象
~~~

注意第二步包含了构造函数的调用，你做为一个程序员被禁止这样去做。你的编译器则没有这个约束，它可以做它想做的一切。因此如果你想建立一个堆对象就必须用 new 操作符，不能直接调用构造函数来初始化对象。

## placement new

有时你确实想直接调用构造函数。在一个已存在的对象上调用构造函数是没有意义的，因为构造函数用来初始化对象，而一个对象仅仅能在给它初值时被初始化一次。但是有时你有一些已经被分配但是尚未处理的(raw)内存，你需要在这些内存中构造一个对象。你可以使用一个特殊的 operator new ，它被称为 placement new。

下面的例子是 placement new 如何使用，考虑一下：

~~~cpp
class Widget {
public:
  Widget(int widgetSize);
  ...
};
Widget * constructWidgetInBuffer(void *buffer,
                                 int widgetSize)
{
  return new (buffer) Widget(widgetSize);
}
~~~

这个函数返回一个指针，指向一个 Widget 对象，对象在转递给函数的 buffer 里分配。当程序使用共享内存或 memory-mapped I/O 时这个函数可能有用，因为在这样程序里对象必须被放置在一个确定地址上或一块被例程分配的内存里。（参见条款 [M4](./item-04.md),一个如何使用 placement new 的一个不同例子。）

在 constructWidgetInBuffer 里面，返回的表达式是：

~~~cpp
new (buffer) Widget(widgetSize)
~~~

这初看上去有些陌生，但是它是 new 操作符的一个用法，需要使用一个额外的变量（buffer），当 new 操作符隐含调用 operator new 函数时，把这个变量传递给它。被调用的 operator new 函数除了待有强制的参数 size\_t 外，还必须接受 void\*指针参数，指向构造对象占用的内存空间。这个 operator new 就是 placement new，它看上去象这样：

~~~cpp
void * operator new(size_t, void *location)
{
  return location;
}
~~~

这可能比你期望的要简单，但是这就是 placement new 需要做的事情。毕竟 operator new 的目的是为对象分配内存然后返回指向该内存的指针。在使用 placement new 的情况下，调用者已经获得了指向内存的指针，因为调用者知道对象应该放在哪里。placement new 必须做的就是返回转递给它的指针。（没有用的（但是强制的）参数 size\_t 没有名字，以防止编译器发出警告说它没有被使用；见条款 [M6](./item-06.md)。）placement new 是标准 `C++` 库的一部分（见 Effective `C++` 条款 49）。为了使用 placement new，你必须使用语句#include &lt;new&gt;（或者如果你的编译器还不支持这新风格的头文件名(再参见 Effective `C++` 条款 49)，&lt;new.h&gt;）。

让我们从 placement new 回来片刻，看看 new 操作符（new operator）与 operator new 的关系，你想在堆上建立一个对象，应该用 new 操作符。它既分配内存又为对象调用构造函数。如果你仅仅想分配内存，就应该调用 operator new 函数；它不会调用构造函数。如果你想定制自己的在堆对象被建立时的内存分配过程，你应该写你自己的 operator new 函数，然后使用 new 操作符，new 操作符会调用你定制的 operator new。如果你想在一块已经获得指针的内存里建立一个对象，应该用 placement new。

（有关更多的不同的 new 与 delete 的观点参见 Effective `C++` 条款 7 和我的文章 Counting objects。）

## Deletion and Memory Deallocation

为了避免内存泄漏，每个动态内存分配必须与一个等同相反的 deallocation 对应。函数 operator delete 与 delete 操作符的关系与 operator new 与 new 操作符的关系一样。当你看到这些代码：

~~~cpp
string *ps;
...
delete ps;                          // 使用delete 操作符
~~~

你的编译器会生成代码来析构对象并释放对象占有的内存。

Operator delete 用来释放内存，它被这样声明：

~~~cpp
void operator delete(void *memoryToBeDeallocated);
~~~

因此，

~~~cpp
delete ps;
~~~

导致编译器生成类似于这样的代码：

~~~cpp
ps->~string();                      // call the object's dtor
operator delete(ps);                // deallocate the memory
                                    // the object occupied
~~~

这有一个隐含的意思是如果你只想处理未被初始化的内存，你应该绕过 new 和 delete 操作符，而调用 operator new 获得内存和 operator delete 释放内存给系统：

~~~cpp
void *buffer =                      // 分配足够的
  operator new(50*sizeof(char));      // 内存以容纳50个char
                                 //没有调用构造函数
...
operator delete(buffer);              // 释放内存
                                 // 没有调用析构函数
~~~

这与在 C 中调用 malloc 和 free 等同。

如果你用 placement new 在内存中建立对象，你应该避免在该内存中用 delete 操作符。因为 delete 操作符调用 operator delete 来释放内存，但是包含对象的内存最初不是被 operator new 分配的，placement new 只是返回转递给它的指针。谁知道这个指针来自何方？而你应该显式调用对象的析构函数来解除构造函数的影响：

~~~cpp
// 在共享内存中分配和释放内存的函数
void * mallocShared(size_t size);
void freeShared(void *memory);
void *sharedMemory = mallocShared(sizeof(Widget));
Widget *pw =                                   // 如上所示,
  constructWidgetInBuffer(sharedMemory, 10);   // 使用
                                               // placement new
...
delete pw;            // 结果不确定! 共享内存来自
                      // mallocShared, 而不是operator new
pw->~Widget();        // 正确。 析构 pw指向的Widget，
                      // 但是没有释放
                      //包含Widget的内存
freeShared(pw);       // 正确。 释放pw指向的共享内存
                      // 但是没有调用析构函数
~~~

如上例所示，如果传递给 placement new 的 raw 内存是自己动态分配的（通过一些不常用的方法），如果你希望避免内存泄漏，你必须释放它。（参见我的文章 Counting objects 里面关于 placement delete 的注释。）

## Arrays

到目前为止一切顺利，但是还得接着走。到目前为止我们所测试的都是一次建立一个对象。怎样分配数组？会发生什么？

~~~cpp
string *ps = new string[10];          // allocate an array of
                                // objects
~~~

被使用的 new 仍然是 new 操作符，但是建立数组时 new 操作符的行为与单个对象建立有少许不同。第一是内存不再用 operator new 分配，代替以等同的数组分配函数，叫做 operator new\[\]（经常被称为 array new）。它与 operator new 一样能被重载。这就允许你控制数组的内存分配，就象你能控制单个对象内存分配一样（但是有一些限制性说明，参见 Effective `C++` 条款 8）。

（operator new\[\]对于 `C++` 来说是一个比较新的东西，所以你的编译器可能不支持它。如果它不支持，无论在数组中的对象类型是什么，全局 operator new 将被用来给每个数组分配内存。在这样的编译器下定制数组内存分配是困难的，因为它需要重写全局 operator new。这可不是一个能轻易接受的任务。缺省情况下，全局 operator new 处理程序中所有的动态内存分配，所以它行为的任何改变都将有深入和普遍的影响。而且全局 operator new 有一个正常的签名（normal signature）(也就单一的参数 size\_t，参见 Effective `C++` 条款 9)，所以如果你决定用自己的方法声明它，你立刻使你的程序与其它库不兼容（参见条款 [M27](./item-27.md)）基于这些考虑，在缺乏 operator new\[\]支持的编译器里为数组定制内存管理不是一个合理的设计。）

第二个不同是 new 操作符调用构造函数的数量。对于数组，在数组里的每一个对象的构造函数都必须被调用：

~~~cpp
string *ps =               // 调用operator new[]为10个
  new string[10];          // string对象分配内存,
                           // 然后对每个数组元素调用
                           // string对象的缺省构造函数。
~~~

同样当 delete 操作符用于数组时，它为每个数组元素调用析构函数，然后调用 operator delete 来释放内存。

就象你能替换或重载 operator delete 一样，你也替换或重载 operator delete\[\]。在它们重载的方法上有一些限制。请参考优秀的 `C++` 教材。（有关优秀的 `C++` 教材的信息，参见本书 285 页的推荐）

new 和 delete 操作符是内置的，其行为不受你的控制，凡是它们调用的内存分配和释放函数则可以控制。当你想定制 new 和 delete 操作符的行为时，请记住你不能真的做到这一点。你只能改变它们为完成它们的功能所采取的方法，而它们所完成的功能则被语言固定下来，不能改变。（You can modify how they do what they do, but what they do is fixed by the language）
