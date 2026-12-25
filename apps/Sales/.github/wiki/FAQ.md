# Questions and answers

## Choosing Sales

**Do I need all the apps?**
No. Sales writes quotes and books orders by itself. [Add others](../../docs/suite.md#who-does-what) when you need them.

**Is it a cloud service?**
No. It runs on a computer you control, and your team reaches it over your own network.

**Can several people use it at once?**
Yes. Install it on one host and give each person an account. If two people change the same order, the second is asked to refresh first.

**Does it work on phones?**
Yes, in the phone's browser, once [private HTTPS](../../docs/companions.md#private-access) is set up.

**Which currencies does it support?**
US dollars only.

**Does it send invoices or take payments?**
No. Accounting shows shipped units for a person to review and invoice.

**Can I import my old orders?**
There is no import. Enter open orders by hand, or [ask about help](https://bartaaisolutions.com).

**Can I change it?**
The code is public so you can read it, but the repository does not include a license yet. [Ask first](https://bartaaisolutions.com) about reuse or changes.

## Using it

**Why can't I edit an order I sent?**
Production may have started on it. Make the change in Demand Desk so everyone sees it.

**Why is the remaining quantity missing?**
The apps' records disagree, or one is missing. [See what to check](../../docs/troubleshooting.md#an-order-says-check-records).

**Why did booked value not drop after a return?**
Booked value is what the customer originally ordered. Credits belong in Accounting.

**I forgot my password.**
A manager can disable the old account and add a new one. A manager who made a recovery code can choose a new password on the sign-in page. [More about accounts](../../docs/user-guide.md#add-your-team).

## Looking after it

**Where are my orders stored?**
In `.sales` in the user folder of the account that runs Sales. If you started with an earlier version, the folder has a longer name that ends in `-sales`.

**Do updates remove my orders?**
No. The database is kept apart from the program. [How updates work](../../docs/install.md#update-sales).

**If I uninstall, do I lose my orders?**
Not unless you delete the data folder yourself. [Uninstall guide](../../docs/uninstall.md).

**Can I just delete the Sales folder?**
Only if no other suite app is on the PC. Otherwise the shared backup stops for every app. [Do this instead](../../docs/uninstall.md#retire-sales-and-keep-the-suite).
