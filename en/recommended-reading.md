# Recommended Reading

So your appetite for information on C++ remains unsated. Fear not, there’s more — much more. In the sections that follow, I put forth my recommendations for further reading on C++. It goes without saying that such recommendations are both subjective and selective, but in view of the litigious age in which we live, it’s probably a good idea to say it anyway.

## Books

There are hundreds — possibly thousands — of books on C++, and new contenders join the fray with great frequency. I haven’t seen all these books, much less read them, but my experience has been that while some books are very good, some of them, well, some of them aren’t.

What follows is the list of books I find myself consulting when I have questions about software development in C++. Other good books are available, I’m sure, but these are the ones I use, the ones I can truly <em>recommend</em>.

A good place to begin is with the books that describe the language itself. Unless you are crucially dependent on the nuances of the official standards documents, I suggest you do, too.

<em>The Annotated C++ Reference Manual</em>, Margaret A. Ellis and Bjarne Stroustrup, Addison-Wesley, 1990, ISBN 0-201-51459-1.

<em>The Design and Evolution of C++</em>, Bjarne Stroustrup, Addison-Wesley, 1994, ISBN 0-201-54330-3.

These books contain not just a description of what’s in the language, they also explain the rationale behind the design decisions — something you won’t find in the official standard documents. <em>The Annotated C++ Reference Manual</em> is now incomplete (several language features have been added since it was published — see [Item 35](./item-35.md)) and is in some cases out of date, but it is still the best reference for the core parts of the language, including templates and exceptions. <em>The Design and Evolution of C++</em> covers most of what’s missing in <em>The Annotated C++ Reference Manual</em>; the only thing it lacks is a discussion of the Standard Template Library (again, see [Item 35](./item-35.md)). These books are not tutorials, they’re references, but you can’t truly understand C++ unless you understand the material in these books.

For a more general reference on the language, the standard library, and how to apply it, there is no better place to look than the book by the man responsible for C++ in the first place:

<em>The C++ Programming Language (Third Edition)</em>, Bjarne Stroustrup, Addison-Wesley, 1997, ISBN 0-201-88954-4.

Stroustrup has been intimately involved in the language’s design, implementation, application, and standardization since its inception, and he probably knows more about it than anybody else does. His descriptions of language features make for dense reading, but that’s primarily because they contain so much information. The chapters on the standard C++ library provide a good introduction to this crucial aspect of modern C++.

If you’re ready to move beyond the language itself and are interested in how to apply it effectively, you might consider my first book on the subject:

<em>Effective C++, Third Edition: 55 Specific Ways to Improve Your Programs and Designs</em>, Scott Meyers, Addison-Wesley, 2005, ISBN 0-321-33487-6.

That book is organized similarly to this one, but it covers different (arguably more fundamental) material.

A book pitched at roughly the same level as my <em>Effective C++</em> books, but covering different topics, is

<em>C++ Strategies and Tactics</em>, Robert Murray, Addison-Wesley, 1993, ISBN 0-201-56382-7.

Murray’s book is especially strong on the fundamentals of template design, a topic to which he devotes two chapters. He also includes a chapter on the important topic of migrating from C development to C++ development. Much of my discussion on reference counting (see [Item 29](./item-29.md)) is based on the ideas in <em>C++ Strategies and Tactics</em>.

If you’re the kind of person who likes to learn proper programming technique by reading <em>code</em>, the book for you is

<em>C++ Programming Style</em>, Tom Cargill, Addison-Wesley, 1992, ISBN 0-201-56365-7.

Each chapter in this book starts with some C++ software that has been published as an example of how to do something correctly. Cargill then proceeds to dissect — nay, <em>vivisect</em> — each program, identifying likely trouble spots, poor design choices, brittle implementation decisions, and things that are just plain wrong. He then iteratively rewrites each example to eliminate the weaknesses, and by the time he’s done, he’s produced code that is more robust, more maintainable, more efficient, and more portable, and it still fulfills the original problem specification. Anybody programming in C++ would do well to heed the lessons of this book, but it is especially important for those involved in code inspections.

One topic Cargill does not discuss in <em>C++ Programming Style</em> is exceptions. He turns his critical eye to this language feature in the following article, however, which demonstrates why writing exception-safe code is more difficult than most programmers realize:

“Exception Handling: A False Sense of Security,” <em>C++ Report</em>, Volume 6, Number 9, November-December 1994, pages 21-24.

If you are contemplating the use of exceptions, read this article before you proceed. If you don’t have access to back issues of the <em>C++ Report</em>, you can find the article at the Addison-Wesley Internet site. The World Wide Web URL is `http://www.awl.com/cp/mec++.html`. If you prefer anonymous FTP, you can get the article from `ftp.awl.com` in the directory `cp/mec++`.

Once you’ve mastered the basics of C++ and are ready to start pushing the envelope, you must familiarize yourself with

<em>Advanced C++: Programming Styles and Idioms</em>, James Coplien, Addison-Wesley, 1992, ISBN 0-201-54855-0.

I generally refer to this as “the LSD book,” because it’s purple and it will expand your mind. Coplien covers some straightforward material, but his focus is really on showing you how to do things in C++ you’re not supposed to be able to do. You want to construct objects on top of one another? He shows you how. You want to bypass strong typing? He gives you a way. You want to add data and functions to classes as your programs are running? He explains how to do it. Most of the time, you’ll want to steer clear of the techniques he describes, but sometimes they provide just the solution you need for a tricky problem you’re facing. Furthermore, it’s illuminating just to see what kinds of things can be done with C++. This book may frighten you, it may dazzle you, but when you’ve read it, you’ll never look at C++ the same way again.

If you have anything to do with the design and implementation of C++ libraries, you would be foolhardy to overlook

<em>Designing and Coding Reusable C++</em>, Martin D. Carroll and Margaret A. Ellis, Addison-Wesley, 1995, ISBN 0-201-51284-X.

Carroll and Ellis discuss many practical aspects of library design and implementation that are simply ignored by everybody else. Good libraries are small, fast, extensible, easily upgraded, graceful during template instantiation, powerful, and robust. It is not possible to optimize for each of these attributes, so one must make trade-offs that improve some aspects of a library at the expense of others. <em>Designing and Coding Reusable C++</em> examines these trade-offs and offers down-to-earth advice on how to go about making them.

Regardless of whether you write software for scientific and engineering applications, you owe yourself a look at

<em>Scientific and Engineering C++</em>, John J. Barton and Lee R. Nackman, Addison-Wesley, 1994, ISBN 0-201-53393-6.

The first part of the book explains C++ for FORTRAN programmers (now <em>there’s</em> an unenviable task), but the latter parts cover techniques that are relevant in virtually any domain. The extensive material on templates is close to revolutionary; it’s probably the most advanced that’s currently available, and I suspect that when you’ve seen the miracles these authors perform with templates, you’ll never again think of them as little more than souped-up macros.

Finally, the emerging discipline of <em>patterns</em> in object-oriented software development (see page 123B) is described in

<em>Design Patterns: Elements of Reusable Object-Oriented Software</em>, Erich Gamma, Richard Helm, Ralph Johnson, and John Vlissides, Addison-Wesley, 1995, ISBN 0-201-63361-2.

This book provides an overview of the ideas behind patterns, but its primary contribution is a catalogue of 23 fundamental patterns that are useful in many application areas. A stroll through these pages will almost surely reveal a pattern you’ve had to invent yourself at one time or another, and when you find one, you’re almost certain to discover that the design in the book is superior to the ad-hoc approach you came up with. The names of the patterns here have already become part of an emerging vocabulary for object-oriented design; failure to know these names may soon be hazardous to your ability to communicate with your colleagues. A particular strength of the book is its emphasis on designing and implementing software so that future evolution is gracefully accommodated (see Items 32 and 33).

<em>Design Patterns</em> is also available as a CD-ROM:

<em>Design Patterns CD: Elements of Reusable Object-Oriented Software</em>, Erich Gamma, Richard Helm, Ralph Johnson, and John Vlissides, Addison-Wesley, 1998, ISBN 0-201-63498-8.

## Magazines†

For hard-core C++ programmers, there’s really only one game in town:

<em>C++ Report</em>, SIGS Publications, New York, NY.

The magazine has made a conscious decision to move away from its “C++ only” roots, but the increased coverage of domain- and system-specific programming issues is worthwhile in its own right, and the material on C++, if occasionally a bit off the deep end, continues to be the best available.

If you’re more comfortable with C than with C++, or if you find the <em>C++ Report</em>’s material too extreme to be useful, you may find the articles in this magazine more to your taste:

<em>C/C++ Users Journal</em>, Miller Freeman, Inc., Lawrence, KS.

As the name suggests, this covers both C and C++. The articles on C++ tend to assume a weaker background than those in the <em>C++ Report</em>. In addition, the editorial staff keeps a tighter rein on its authors than does the <em>Report</em>, so the material in the magazine tends to be relatively mainstream. This helps filter out ideas on the lunatic fringe, but it also limits your exposure to techniques that are truly cutting-edge.

## Usenet Newsgroups

Three Usenet newsgroups are devoted to C++. The general-purpose anything-goes newsgroup is `comp.lang.c++`. The postings there run the gamut from detailed explanations of advanced programming techniques to rants and raves by those who love or hate C++ to undergraduates the world over asking for help with the homework assignments they neglected until too late. Volume in the newsgroup is extremely high. Unless you have hours of free time on your hands, you’ll want to employ a filter to help separate the wheat from the chaff. Get a good filter — there’s a lot of chaff.

In November 1995, a moderated version of `comp.lang.c++` was created. Named `comp.lang.c++.moderated`, this newsgroup is also designed for general discussion of C++ and related issues, but the moderators aim to weed out implementation-specific questions and comments, questions covered in the extensive on-line FAQ (“Frequently Asked Questions” list), flame wars, and other matters of little interest to most C++ practitioners.

A more narrowly focused newsgroup is `comp.std.c++`, which is devoted to a discussion of the C++ standard itself. Language lawyers abound in this group, but it’s a good place to turn if your picky questions about C++ go unanswered in the references otherwise available to you. The newsgroup is moderated, so the signal-to-noise ratio is quite good; you won’t see any pleas for homework assistance here.

> † As of January 2008, both of these magazines have ceased publication. There are currently no broad-circulation paper publications devoted to C++.
