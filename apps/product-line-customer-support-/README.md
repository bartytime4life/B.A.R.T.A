# Product Support

**What do we sell, who has one, what goes wrong with it, and who is waiting for an answer?**

Product Support is the Business Suite app for your product line and customer support. It keeps products, serial numbers, warranties, known issues and customer cases together, so the person who answers the phone can see all of it on one page. It runs on your own computer with Node.js 24 and nothing else to install.

![A support case: the conversation, the customer and warranty, and the known issue behind it](docs/images/case.png)

*A made-up company and made-up people, from the built-in sample.*

> **Version 0.1.** Nobody has run a real support desk on it yet. It doesn't send or receive email. [What it does not do](docs/limits.md)

## What it does

| | |
| --- | --- |
| **Today** | Late replies, follow-ups, safety reports and cases nobody has picked up |
| **Cases** | Every question, problem, warranty claim and return, with a reply time that counts your working hours |
| **Products** | Lines, stages from planned to ended, last sale and end of support dates, warranty length, serial numbers |
| **Known issues** | What the customer sees, the workaround and the fix. Mark one fixed and you get a list of the customers to tell |
| **Answers** | Good replies you write once, approve and reuse. Likely ones show up beside each case |
| **Other apps** | The order, delivery and return behind a case, new products and customers to add, and reminders in Workflow |
| **Ask AI** | A model on your own computer drafts a reply or sums up a case. A person checks and sends it |
| **Reports** | Which products and issues cost the most help, first replies on time, and what cases cost |

![The Today page](docs/images/today.png)

## Try the sample

Double-click `Demo.cmd` on Windows, or run:

```
node server.mjs --demo
```

Open http://127.0.0.1:4441. Change anything you like. It is gone when you close it.

## Start for real

Double-click `Launch.cmd` or run `node server.mjs`, and open http://127.0.0.1:4440. Create the first owner account, then follow the [user guide](docs/user-guide.md).

## Guides

- [User guide](docs/user-guide.md): set up, answer a case, handle a known issue
- [Connect the other apps](docs/connect.md): orders, shipments, returns and Workflow
- [Ask AI](docs/assistant.md): draft a reply with a local model
- [Install, back up, move and remove](docs/install.md)
- [What it does not do](docs/limits.md)
- [Why it is built this way](docs/design.md), and what could come next
- [Security and privacy](SECURITY.md)

## Check the code

```
node --test
```
