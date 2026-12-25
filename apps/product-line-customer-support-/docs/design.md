# Why it is built this way

The repository started with one line: "product line & customer support". This page says how that was read, so it is easy to change.

## The gap in the suite

Sales, Shipping & Receiving, Accounting and the other apps follow an order until it is paid. None of them keeps what happens after that: which customer has which serial number, whether it is still covered, what keeps breaking, and who is waiting for a reply. This app owns those records.

## Main decisions

**Products and support in one app.** A case is easier to answer when the warranty and the known issues are on the same page, and a product is easier to improve when its cases are.

**Same shape as Payroll and the Employee Portal.** Node.js 24, SQLite, no packages, records outside the app folder, a sample mode, and accounts with roles.

**Reply times count working hours.** A case that arrives on Friday evening isn't late on Saturday.

**Telling people about a fix is a list, not a good intention.** It is the step that gets forgotten.

**Safety stops the case.** Someone with responsibility has to write down a decision.

**The warranty date is saved on the serial number.** A new policy can't change an old promise.

**The other apps are read, never changed.** Each record keeps one owner. What they share is shown beside the case and not copied, except for products and customers that someone picks.

**Workflow gets a case number and a date.** Customer details stay here.

**Nothing is sent automatically.** A wrong email to a customer can't be taken back, so a person sends each one.

## Next, in order of value

1. Try it with real cases for two weeks and change what gets in the way.
2. Record serial numbers when goods leave in Shipping & Receiving, so they register themselves here.
3. Turn incoming email into cases.
