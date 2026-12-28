# 附录 4　为智能指标实作 `operator->*`（Implementing `operator->*` for Smart Pointers）译者：陈崴

侯捷注：本文系北京《程序员》杂志 2001/09 的文章。译笔顺畅，技术饱满。承译者陈崴先生与《程序员》杂志负责人蒋涛先生答允，转载於此，以飨台湾读者，非常感谢。未得陈崴先生与蒋涛先生二人之同意，任何人请勿将此文再做转载。

译注：以下是本文所采用的几个特别请读者注意的术语：

client ： 客端。

type： 型别。为避免和其他近似术语混淆，本文译为「型别」而非「类型」。

instantiated：具现化。「针对一个 template，具体实现出一份实体」的意思。

instance： 实体。「案例」是错误的译法。

parameter： 叁数。或称型式叁数，形叁。

argument： 引数。或称实质叁数，实叁。

user-defined：使用者自定

至於 class, object, data member, member function, constructor, destructor,

template 等术语，皆保留不译。

当我撰写 More Effective `C++`: 35 Ways to Improve Your Programs and Designs (Addison-Wesley, 1995) 时，我在其中探讨了一个主题：智能指标（smart pointers）。结果，我收到许多询问，其中最有趣的一个问题来自 Andrei Alexandrescu，他问到：『一个真正很有智能的智能指标，该不该对 `operator->*` 实施多载化呢？我从未看过有人那麽做』。是啊，我也从未看过有人那麽做，所以我决定试试。我所获得的结果深具启发意义，远比「实现 `operator->*`」更多，其中涉及极有趣也极有用的 templates 运用方式。

## 检阅 `operator->*`

如果你和绝大多数程式员一样，你大概不曾用过 `operator->*`。因此，在我解释如何针对智能指标实作这个 operator 之前，我得先带你检阅一下它的内建行为。

假设有一个 class C，一个指标 pmf ，用以指向 C 的无叁数 member function，以及一个指标 pc，用以指向 C object。以下运算式：

~~~cpp
(pc->*pmf)();   // 在 *pc 身上唤起 member function *pmf。
~~~

会在「pc 所指的那个 object」身上唤起 pmf 所指的那个 member function。一如程式列表一所示，一个指向 member functions 的指标，其行为类似指向一般函式的指标，只是语法稍稍复杂些而已。透过这种方式来写码，环绕 pc-&gt;\*pmf 的小括号是必要的，因为编译器会把以下式子：

~~~cpp
pc->*pmf();   // 错误！
~~~

视为：

~~~cpp
pc->*(pmf()); // 错误！
~~~

## 程式列表一

~~~cpp
class Wombat {          // wombats 是澳洲特产的一种有袋动物，
public:                 // 看起来有点像狗。
    int dig();          // 传回 depth dug
    int sleep();        // 传回 time slept
};
typedef int (Wombat::*PWMF)(); // PWMF：一个指向 Wombat member function 的指标。
Wombat *pw = new Wombat;
PWMF pmf = &Wombat::dig;   // 令 pmf 指向 Wombat::dig
(pw->*pmf)();              // 这和 pw->dig(); 相同。
pmf = &Wombat::sleep;      // 令 pmf 指向 Wombat::sleep
(pw->*pmf)();              // 这和 pw->sleep(); 相同。
~~~

## 为支援 `operator->*` 而做的设计

就像许多运算子一样，`operator->*` 也是二元的：它接受两个引数。当我们针对智能指标实作 `operator->*`时，其左引数是个智能指标，指向一个型别为 T 的物件。其右引数是个指标，指向 class T 的一个 member function。呼叫 `operator->*`之後，我们对其回传值唯一能做的事情就是给它一个叁数列，使它成为一个「函式呼叫」。所以，`operator-` &gt;\*的回传型别必须是某种「`operator()`（所谓 function call operator）得以施行於上」的东西。`operator->*` 的回传值代表一个审理中的、未完成的函式呼叫，所以我把 `operator->*`传回的物件型别称为 PMFC，意思是一个 "Pending Member Function Call."把这些整合在一起，於是我们获得程式列表二的虚拟码（pseudocode）：

## 程式列表二（pseudocode）

~~~cpp
class PMFC {               // "Pending Member Function Call"
public:
    ...
    return type operator()( parameters ) const;     // 译注(1)
    ...
};
template<typename T>        // template，用於 T 智能指标，可以支援 operator->*。
class SP {
public:
    ...
    const PMFC operator->*( return type (T::*pmf)( parameters ) ) const;
         // 译注(2)
    ...
};
// 译注：上述(1)的 return type 和 parameters 必须和 (2) 中的对应物完全一样。
~~~

由於每一个 PMFC object 都代表着一个未完成的呼叫：呼叫 `operator->*` 所接收到的 member function，因此 member function 和 `PMFC::operator()` 所期待的叁数列完全相同。为了简化事情，我假设 T 的 member functions 不接受任何引数（稍後我会移除这项限制），这意味你可以将程式列表二重新定义为程式列表三。

## 程式列表三

~~~cpp
class PMFC {
public:
    ...
    return type operator()() const;
    ...
};
template<typename T>
class SP {
public:
   ...
    const PMFC operator->*( return type (T::*pmf)() ) const;
    ...
};
~~~

上述「pmf 所指向之 member function」的回传型别究竟会是什麽呢？可能是 int, double, 也可能是 const Wombat&amp;。是的，它可能是任何型别。你应该将这种无穷可能的组合以 template 来表现。於是，`operator->*` 现在变成了一个 member function template。此外，PMFC 也变成了一个 template，因为不同的「`operator->*` 具现体」会传回不同型别的 PMFC objects。每个 PMFC object 在其 `operator()` 被唤起时，都必须知道回传型别是什麽。

一旦将它模板化（templatization）之後，你便可以舍弃虚拟码（pseudocode），写出真正的 PMFC 和 `SP::operator`-&gt;\*，如程式列表四。

## 程式列表四

~~~cpp
template<typename ReturnType>   // template，用於一个「回传型别为 ReturnType」的
class PMFC {                    // 未完成的 member function call。
public:
    ...
    ReturnType operator()() const;
    ...
};
template<typename T>
class SP {
public:
    ...
    template<typename ReturnType>
        const PMFC<ReturnType>
            operator->*( ReturnType (T::*pmf)() ) const;
    ...
};
~~~

## 无任何叁数的 Member Functions

身为一个未完成的 member function call，PMFC 需要知道两样东西，才能实作其 `operator()`：(1) 它究竟要呼叫哪个 member function，(2) 在哪个 object 身上唤起该 member function。PMFC constructor 应该是索取这些引数的一个合适地点。此外，将上述两样东西放在一个标准的 pair object 内似乎也是个好主意。於是我们获得程式列表五。

## 程式列表五

~~~cpp
template<typename ObjectType,        // 提供 mem func 的那个 class。
         typename ReturnType,        // mem func 的回传型别。
         typename MemFuncPtrType>    // mem func 的完整标记。
class PMFC {
public:
    typedef std::pair<ObjectType*, MemFuncPtrType> CallInfo;
    PMFC(const CallInfo& info): callInfo(info) {}
    ReturnType operator()() const
        { return (callInfo.first->*callInfo.second)(); }
private:
    CallInfo callInfo;
};
~~~

乍见之下虽然似乎很复杂，其实相当简单。当你产生一个 PMFC，你必须指出要呼叫哪一种 member function（译注：这就是上述 MemFuncPtrType 的作用），并指出在哪一种 object 身上唤起它（译注：这就是上述 ObjectType 的作用）。稍後当你唤起 PMFC 的 `operator()`函式，後者所唤起的便是这个「型别已被完整储存（记录）下来」的 member function。

请注意上述的 `operator()` 系根据语言内建的 `operator->*` 实作出来。要知道，只有当智能指标的「使用者自定之 `operator->*`」被呼叫，才会产生出一个 PMFC objects，这暗喻「使用者自定之 `operator->*`」应该根据「语言内建的 `operator->*`」实作出来。这和我们所熟知的以下事实是一个很好的对称：「使用者自定之 `operator->`」的行为，和「语言内建之 `operator->`」彼此关连，因为 `C++` 对於「使用者自定之 `operator->`」的每一个呼叫，最终都是（隐喻地）呼叫到「语言内建的 `operator->`」。如此的对称现象令人安心，表示目前的设计走在正确的方向上。

你可能已经注意到了，ObjectType, ReturnType, 和 MemFuncPtrType 三个 template parameters 似乎有点赘馀。因为如果我们拥有 MemFuncPtrType，我们就能够推演出 ObjectType 和 ReturnType。毕竟不论 ObjectType 或 ReturnType，都是 MemFuncPtrType 的一部份。的确，我们能够使用「模板偏特化」（partial template specialization）技术，从 MemFuncPtrType 推导出 ObjectType 和 ReturnType，但由於支援「偏特化」技术之商用编译器还不十分普及（译注：例如 Visual `C++` 6 就没有支援），所以我没有选择这种作法。如果想基於「偏特化技术」来进行设计，相关细节请看稍後的「Partial Template Specialization 与 `operator->*`」方块文字。

有了程式列表五中的 PMFC 实作内容，`SP<T>` 的 `operator->*` 几乎已经完成。它所传回的 PMFC object 需要一个 object pointer 和一个 member function pointer 做为初值。一如程式列表六所示，智能指标习惯上会有一个 data member 用来存放 object pointer；至於 member function pointer，其实就是 `operator->*` 所接获的引数。因此，程式列表七的代码应该可以有效运作。以我所测试的两个编译器（Visual `C++` 6 和 egcs 1.1.2）而言，的确如此。

## 程式列表六

~~~cpp
template <typename T>
class SP {
public:
    SP(T *p): ptr(p) {}
    template <typename ReturnType>
        const PMFC<T, ReturnType, ReturnType (T::*)()>
            operator->*(ReturnType (T::*pmf)()) const
                { return std::make_pair(ptr, pmf); }
    ...
private:
    T* ptr;
};
~~~

## 程式列表七

~~~cpp
#include <iostream>
#include <utility>
using namespace std;
template<typename ObjectType, typename ReturnType, typename MemFuncPtrType>
class PMFC { ... };              // 一如以往
template <typename T>            // 一如以往
class SP { ... };
class Wombat {
public:
    int dig()
    {
        cout << "Digging..." << endl;
        return 1;
    }
    int sleep()
    {
        cout << "Sleeping..." << endl;
        return 5;
    }
};
int main()
{                                     // 一如以往，PWMF 是个指标，
    typedef int (Wombat::*PWMF)();    // 指向一个 Wombat member function
    SP<Wombat> pw = new Wombat;
    PWMF pmf = &Wombat::dig;   // 令 pmf 指向 Wombat::dig
    (pw->*pmf)();              // 唤起我们的 operator->*;
                               // 印出 "Digging..."
    pmf = &Wombat::sleep;      // 令 pmf 指向 Wombat::sleep
    (pw->*pmf)();              // 唤起我们的 operator->*;
}                              // 印出 "Sleeping..."
~~~

是的，我发现了，这份程式码会出现资源漏洞（resource leak），因为被 new 出来的 Wombat 从未被 delete。此外，这份程式码使用了一个 using directive（也就是 using namespace std;），而其实使用 using declarations 也就够了。请试着把焦点放在 `SP::operator`-&gt;\* 和 PMFC 的互动上，不要太拘泥如此小节。如果你了解 (pw-&gt; \*pmf)() 的行为由来，毫无问题你的实力必可轻易修正上例关於编程风格上的缺失。

顺带一提，由於 `operator->*` member functions 和所有的 PMFC member functions 都是 inline 函式（虽然并无明显宣告），因此，你可以预期，针对以下述句所产生出来的码：

~~~cpp
(pw->*pmf)();
~~~

其中运用 SP 和 PMFC 的情况，将和以下等值述句所产生出来的码没有两样：

~~~cpp
(pw.ptr->*pmf)();
~~~

其中只使用内建运算动作。因此，使用 SP's 的多载化 `operator->*` 和 PMFC's 的多载化 `operator()`，执行期成本可以为零：程式码的额外成本为零，资料的额外成本也为零。当然，实际成本视你的编译器的最佳化能力、你的标准程式库对於 pair 和 make\_ pair 的实作而定。以我所测试的两个编译器（及其附带的标准程式库）而言，打开所有最佳化选项後，有一个编译器会获得执行期零成本的 `operator->*` 实作码，另一个不会。

## 加上对 const Member Functions 的支援

请仔细看看 `SP<T>` 的 `operator->*` 函式的正式叁数：ReturnType (T::\*pmf)()。让我更明确地提示你，它不是 ReturnType (T::\*pmf)() const。这意味，没有任何一个「指向 const member function」的指标可以被传递给 `operator->*`，这也就意味 `operator->*` 不支援 const member functions。如此露骨的不公平待遇在一个具有良好设计的软体系统中是毫无地位的。幸运的是，我们很容易破除这项限制。只要为 SP 加上第二个 `operator->*`template，整份设计就可适用於「指向 const member functions」的指标；见程式列表八。有趣的是，PMFC 的内容不需有任何改变，因为其型别叁数 MemFuncPtrType 会系结到任何一个 member function pointer 型别身上，不论那个 member function 是否为 const。

## 程式列表八

~~~cpp
template <typename T>
class SP {
public:
    ...                     // 如前
    template <typename ReturnType>
        const PMFC<T, ReturnType, ReturnType (T::*)() const>  // 加上 const
            operator->*(ReturnType (T::*pmf)() const) const   // 加上 const
                { return std::make_pair(ptr, pmf); }
    ...                     // 如前
};
~~~

## 支援「拥有叁数的 Member Functions」

有了零叁数的经验在手，我们接下来设法支援「一个指标，指向 member function，该 member function 拥有一个叁数」。整个过程出乎意料地简单，因为你唯一需要做的就是修改 `operator->*` 所接受的叁数型别，然後透过 PMFC 传播这项改变。事实上，你唯一需要做的就是为 `operator->*` 增加一个新的 template 叁数，其型别应该是被指向的 member function 所能（所愿）接受的叁数型别。然後修改其他每一样需要与此保持一致性的东西。此外，由於 `SP<T>` 也应该同时支援「接受零个叁数」的 member functions 和「接受一个叁数」的 member functions，所以你应该为它添加一个新的 `operator->*` template。在程式列表九中，我只展示对於 nonconst member functions 的支援，事实上对 const member functions 的支援也应该同时完成。

## 程式列表九

~~~cpp
template <typename ObjectType, typename ReturnType, typename MemFuncPtrType>
class PMFC {
public:
    typedef pair<ObjectType*, MemFuncPtrType> CallInfo;
    PMFC(const CallInfo& info)
   : callInfo(info) {}
    // 支援 0 个叁数
    ReturnType operator()() const
        { return (callInfo.first->*callInfo.second)(); }
    // 支援 1 个叁数
    template<typename Param1Type>
    ReturnType operator()(Param1Type p1) const
            { return (callInfo.first->*callInfo.second)(p1); }
private:
    CallInfo callInfo;
};
template <typename T>
class SP {
public:
    SP(T *p): ptr(p) {}
    // 支援 0 个叁数
    template <typename ReturnType>
        const PMFC<T, ReturnType, ReturnType (T::*)()>
            operator->*(ReturnType (T::*pmf)()) const
                { return std::make_pair(ptr, pmf); }
    // 支援 1 个叁数
    template <typename ReturnType, typename Param1Type>
        const PMFC<T, ReturnType, ReturnType (T::*)(Param1Type)>
            operator->*(ReturnType (T::*pmf)(Param1Type)) const
                { return std::make_pair(ptr, pmf); }
    ...
private:
    T* ptr;
};
~~~

一旦你能够处理零个叁数和一个叁数，就很容易处理任意个数的叁数。让我做个整理，为了支援「具有 n 个叁数」的 member functions，请在 SP 中宣告两个 member template `operator->*`，一个用来支援 nonconst member functions，一个用来支援 const 版本。每一个 `operator->*` template 都应该获得 n+1 个型别叁数，其中 n 个做为函式叁数使用，剩馀那个用来指定函式回传型别。接下来，在 PMFC 中加上对应的 `operator()` template，就大功告成了。

## 将所有对 `operator->*` 的支援工作包装起来

许多应用软体对智能指标有多种不同的变化运用，如果他们必须针对每一种应用，重复上述工作，他们一定不会高兴。如果你想看看智能指标的变化应用，包括像杀手一般酷的 `C++` 程式，请看 Kevin S. Van Horn 的网站 http:// www.xmission.com/ \~ksvsoft/code/smart\_ptrs.html。幸运的是，对 `operator->*` 的所有支援工作，可以被包装为一个 base class 型式，如程式列表十。

## 程式列表十

~~~cpp
template <typename T>   // 这是一个 base class，用来包装智能指标
class SmartPtrBase {    // 对 operator->* 的支援。
public:
    SmartPtrBase(T *initVal): ptr(initVal) {}
    // 支援 0 个叁数。
    template <typename ReturnType>
        const PMFC<T, ReturnType, ReturnType (T::*)()>
            operator->*(ReturnType (T::*pmf)()) const
                { return std::make_pair(ptr, pmf); }
    // 支援 1 个叁数。
    template <   typename ReturnType, typename Param1Type>
        const PMFC<T, ReturnType, ReturnType (T::*)(Param1Type)>
            operator->*(ReturnType (T::*pmf)(Param1Type)) const
                { return make_pair(ptr, pmf); }
    ...
protected:
    T* ptr;
};
~~~

凡是希望提供 `operator->*`支援能力的智能指标，只需继承 SmartPtrBase 即可。但是，只有当「智能指标内含一个一般指标，用以完成真正的指向动作」时，上述设计才适用。「内含一般指标」是最常见的一种智能指标设计方式，但还有其他不同的设计，这类不同的设计可能需要以不同於此处所描述的方式，将 `operator->*` 机能包装起来。其中最好的方式或许是利用 private 继承机制，因为如果使用 public 继承机制，便有必要为 SmartPtrBase 加上一个 virtual destructor，因而增加其大小（以及其所有 derived classes 的大小）。Private 继承机制可以避免付出这样的代价，虽然，它需要一个 using declaration（见程式列表十一）以便让「以 private 方式继承而来的 `operator->*` templates」成为 public。如果要把它们包装得更好，可以将 SmartPtrBase 和 PMFC template 都放进一个命名空间（namespace）中。

## 程式列表十一

~~~cpp
template <typename T>
class SP: private SmartPtrBase<T> {
public:
    SP(T *p ): SmartPtrBase<T>(p) {}
    using SmartPtrBase<T>::operator->*;    // 让「private 继承而来的
                                           // operator->* templates」成为 public。
    // 智能指标的一般函式放在这儿。operator->* 机能则是藉由继承机制获得。
};
~~~

## 松散的结尾

在我完成针对智能指标而做的 `operator->*` 支援工作後，我把我的解法公布於 Usenet 的消息群组 comp.lang.c++.moderated，看看我是否遗漏了什麽。很快地 Esa Pulkkinen 做出了以下言论：

你的方法至少有两个问题：

1. 你无法使用 pointers to data members（虽然这很容易解决）。

2. 你无法使用「使用者自定（user-defined）」的 pointers-to-members。如果有人多载化了 `operator->*`，令它接受「行为类似 member pointers」的某些 objects，你可能会想要在你的 smart pointer class 中支援如此的 "smart pointers to members" 。不幸的是，你需要 traits classes 才能获得这种多载化後的 `operator->*` 的回传型别。

Smart pointers to members! 喔欧，Esa 是对的。（事实上比我最初所了解的还要正确。就在撰写本文草稿之後的很短时间内，我的一个客户对我展现了一个问题，该问题可以使用 smart pointers to members 自然地解决掉。我也很惊讶。）幸运的是，本文已经够长了，我可以在这里停下来，把解决 Esa 的评论的工作留给读者。我决定这麽做。

## 摘要

如果你的目标是要让你的智能指标（smart pointers）的行为尽可能相容於内建（原生）指标，你应该支援 `operator->*`，就像内建指标的作为一样。运用 class templates 和 member templates，我们得以比较轻松地实作出如此的支援能力。把这些实作码包装为一个 base class，可以增加其复用性，方便其他智能指标的设计者。

## 致谢

Andrei Alexandrescu 除了引起我对 `operator->*` 的最初兴趣，也帮我简化了我对 PMFC 的实作。Andrei 还针对本文早期草稿提供了极富深刻意义的见解，并附带原始码。Esa Pulkkinen 和 Mark Rodgers 也做了相同的贡献。他们对本文提供的协助，使我受惠良多。

## 作者

Scott 是一位 `C++` 顾问，也是 Effective `C++` CD-ROM, Effective `C++`, 和 More Effective `C++` 的作者。你可以透过 http://www.aristeia.com/ 和他联络。

## 译者

陈崴，自由撰稿人，专长 `C++`/Java/OOP/GP/DP。

## sidebar : Partial Template Specialization 与 `operator->*`

在我撰写本文期间，Esa Pulkkinen 和 Mark Rodgers 告诉我，模板偏特化技术（partial template specialization）可用来从一个「 pointer to member function」型别中萃取出该 member function 所属的 class 型别，以及函式回传型别。唯一需要的是施行 traits 技术，那是一种被广泛运用於 `C++` 标准程式库的技术。关於 traits 技术，请叁考 Nathan Myers 的文章："Traits: A New and Useful Template Technique," `C++` Report, June 1995，此文也出现於 http://www.cantrip .org/traits.html。

Mark Rodgers 建议程式列表十二所列的那些 templates，它们用来接受零个叁数或一个叁数的 member functions。要将它们扩充为接受更多叁数，当然毫无问题而且作法十分直接了当。有了这些 templates，PMFC 就可以简化为「只需一个型别叁数，亦即 MemFuncPtrType」。那是因为，另两个型别叁数 ObjectType 和 ReturnTypecan 可根据 MemFuncPtrType 推导出来：

- ObjectType 是 `MemFuncTraits<Mem FuncPtrType>`::ObjectType.

- ReturnType 是 `MemFuncTraits<Mem FuncPtrType>`::ReturnType.

## 程式列表十二

~~~cpp
template <typename T>                       // traits class
struct MemFuncTraits {};
template <typename R, typename O>           // partial specialization
struct MemFuncTraits<R (O::*)()> {          // for zero-parameter
    typedef R ReturnType;                   // non-const member
    typedef O ObjectType;                   // functions
};
template <typename R, typename O>           // partial specialization
struct MemFuncTraits<R (O::*)() const> {    // for zero-parameter
    typedef R ReturnType;                   // const member
    typedef O ObjectType;                   // functions
};
template <typename R, typename O, typename P1>  // partial specialization
struct MemFuncTraits<R (O::*)(P1)> {            // for one-parameter
    typedef R ReturnType;                       // non-const member
    typedef O ObjectType;                       // functions
};
template <typename R, typename O, typename P1> // partial specialization
struct MemFuncTraits<R (O::*)(P1) const> {     // for one-parameter
    typedef R ReturnType;                      // const member
    typedef O ObjectType;                      // functions
};
~~~

运用这些 templates，我们便可获得程式列表十三中新的 PMFC。我不打算在这里告诉你 traits 的技术细节，也不打算解释为什麽 typename 必须出现在 template 内的型别名称之前。上述这些 templates 可以大量降低 smart pointer classes「欲支援 `operator->*`」时的工作量。事实上，Mark Rodgers 提醒了我们，单单一个 `operator->*` template 就可以支援所有可能的 member function pointers，不论後者所指向的 member functions 接受多少个叁数，也不论那些 member functions 是否为 const。是的，只要将 SP（或 SmartPtrBase）中所有的 `operator->*` templates 全部取代为程式列表十四的码即可。型别叁数 MemFuncPtrType 将被系结於任何一种 pointer to member function 型别身上，不论该 member function 的叁数个数、回传型别、常数性（constness）。整个 pointer to member function 型别会被传递给 PMFC，在那里，偏特化机制（partial specialization）会起而行，将我们所在乎的各个型别抓出来。

## 程式列表十三

~~~cpp
template <typename MemFuncPtrType>
class PMFC {
public:
    typedef typename MemFuncTraits<MemFuncPtrType>::ObjectType ObjectType;
    typedef typename MemFuncTraits<MemFuncPtrType>::ReturnType ReturnType;
    ...                 // 一如以往
};
~~~

## 程式列表十四

~~~cpp
template <typename MemFuncPtrType>
const PMFC<MemFuncPtrType>
operator->*(MemFuncPtrType pmf) const
{ return std::make_pair(ptr, pmf); }
~~~

陈崴注 1：完整程式码如下，并附个人测试心得：

~~~cpp
// vc6[x]  cb4[x]  gcc2.91.57_on_win32[o]
#include <iostream>
#include <utility>   // for pair and make_pair()
using namespace std;
// partial specialization 技术只有 GCC 和 BCB 支援。VC6 失败。
template <typename T>
struct MemFuncTraits { };
template <typename R, typename O>
struct MemFuncTraits<R (O::*)()> {
  typedef R ReturnType;
  typedef O ObjectType;
};
template <typename R, typename O>
struct MemFuncTraits<R (O::*)() const> {
  typedef R ReturnType;
  typedef O ObjectType;
};
template <typename R, typename O, typename P1>
struct MemFuncTraits<R (O::*)(P1)> {
  typedef R ReturnType;
  typedef O ObjectType;
};
template <typename R, typename O, typename P1>
struct MemFuncTraits<R (O::*)(P1) const> {
  typedef R ReturnType;
  typedef O ObjectType;
};
template <typename MemFuncPtrType>
class PMFC {
public:
  typedef typename MemFuncTraits<MemFuncPtrType>::ObjectType ObjectType;
  typedef typename MemFuncTraits<MemFuncPtrType>::ReturnType ReturnType;
  typedef std::pair<ObjectType*, MemFuncPtrType> CallInfo;
  PMFC(const CallInfo& info) : _callinfo(info) { }
  // support for 0 parameter
  ReturnType operator()() const
    { return (_callinfo.first->*_callinfo.second)(); }
  // support for 1 parameter
  template <typename Param1Type>
    ReturnType operator()(Param1Type p1) const
      { return (_callinfo.first->*_callinfo.second)(p1); }
private:
  CallInfo _callinfo;
};
template <typename T>
class SmartPtrBase {
public:
  SmartPtrBase(T *p) : ptr(p) { }
  template <typename MemFuncPtrType>
    const PMFC<MemFuncPtrType> operator->*(MemFuncPtrType pmf) const
      {  return std::make_pair(ptr, pmf); }
private:
  T* ptr;  // dumb pointer
};
template <typename T>
class SP : public SmartPtrBase<T> {   // (1) 原文采用 private 继承，GCC 失败。注
public:
  SP(T *p) : SmartPtrBase<T>(p) { }
  using SmartPtrBase<T>::operator->*;  // (2) 在 G++ 中可编译但无作用
  // normal smart pointer functions would go here.
};
/*
●   注：
         原文 (1) 采用 private 继承，但是 GCC 不支援「以 using declaration 突破
private inheritance的限制」（可却又允许 (2) 通过编译，怪！），造成 main()之中凡
使用 pw->* 即出现编译错误。只好在此改为 public。既然采用 public inheritance，(2)
的有无也就无关宏旨了。但是，《C++ Primer 中文版》p.981 讲「以 using declaration 突
破 private inheritance 的限制」，我以 981.cpp 试之，G++ 却又表现良好。为什麽？请
叁考：well-known bug in G++: "Using declarations in classes do not work!"见
Frequently Reported Bugs in GCC 2.95 (http://gcc.gnu.org/bugs.html)
*/
class Wombat {
public:
  int dig() { cout << "Digging..." << endl;  return 1; }
  int sleep() { cout << "Sleeping..." << endl;  return 5; }
  int eat() const { cout << "Eatting..." << endl;  return 7; }
  int move(int op) { cout << "Moving..." << endl;  return 9; }
};
typedef int(Wombat::*PWMF)();
typedef int(Wombat::*PWMFC)() const;
typedef int(Wombat::*PWMF1)(int);
void main()
{
  SP<Wombat> pw = new Wombat;
  PWMF pmf = &Wombat::dig;
  (pw->*pmf)();               // Digging...
  pmf = &Wombat::sleep;
  (pw->*pmf)();               // Sleeping...
  PWMFC pmfc = &Wombat::eat;
  (pw->*pmfc)();              // Eatting...
  PWMF1 pmf1 = &Wombat::move;
  (pw->*pmf1)(2);             // Eatting...
}
~~~

陈崴注 2：作者在文中提到 wombat 是一种澳洲特产的一种有袋动物，看起来有点像狗。但从像片来看并非如此。wombat 是夜行性动物，喜欢掘土，并不凶猛。下面是 wombat 的玉容：

作者也许想成另一种澳洲特产 dingo，那是野生而极似狗的凶猛动作，有攻击性，曾有小孩被这种动物咬死。
