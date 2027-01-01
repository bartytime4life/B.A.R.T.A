# Moving in from other software

If the business already has records elsewhere, bring in its balances once. Ledger then carries on from there.

Everything here is on **Chart of accounts**. Past transactions don't come across, so keep your old software or its exports for earlier years.

![Choosing the software you are moving from, with QuickBooks, Xero, FreshBooks, Wave, Zoho Books, Sage, NetSuite, Business Central and Odoo](../images/app/import.webp)

## Use the guide

In the suite, the B.A.R.T.A page has **Switch to B.A.R.T.A**. It reads CSV and Excel files, explains what needs fixing, lets you practice in an empty copy and then opens this import already filled in. It also fills Purchasing Manager. The steps below do the Accounting part by hand.

## Import from files

This works with any accounting software that exports CSV files.

1. In your old software, run these reports for the same day and save each one as CSV. The end of a month or year is easiest.
   - A trial balance
   - Unpaid invoices and unpaid bills, with number, date, due date and open balance
   - Customers and vendors, if you want their contact details
2. Choose **Import**, then **Choose files**. Enter the day the reports are for, how dates look in them, and add the files you have.
3. Choose **Check files**. Ledger lists what it found and suggests which of your accounts each one matches. In a new company it matches common names to the accounts already there, such as “Business Checking” to 1000, Checking. Change any that are wrong, or add the account as a new one. Later imports remember what you chose, until you undo the import you chose it in.
4. Choose **Save and review balances**. The opening balances screen opens, already filled in.
5. Compare it with your old trial balance, then choose **Post opening balances**.

If you only have Excel files, open each one and use **Save As → CSV** in Excel. The files can be up to 3 MB in total.

## Import by connecting

In the online edition, Ledger can read QuickBooks Online, Xero, FreshBooks, Wave, Zoho Books, Sage Accounting, NetSuite, Business Central and Odoo directly, if whoever runs your Ledger has set that up. Systems that are ready show **Connect**. The others show **Use files**.

Ledger reads the other system once, as of today, then disconnects. It never changes anything there and doesn't keep the access. You check everything before it is saved.

> [!NOTE]
> These connections have been tested with sample answers, not yet with real accounts. Compare the result with the other system's own trial balance before you post it.

## Enter balances yourself

Choose **Opening balances**.

1. Set the date to the last day covered by your old records. It must come before your first entry in Ledger.
2. Copy each balance from that day's trial balance into Debit or Credit. Mid-year, include income and expenses so far.
3. Choose **+ Unpaid invoice** or **+ Unpaid bill** for each one still open. They replace the accounts receivable and accounts payable balances, and let you record each payment later.
4. When the bottom line says **Balanced**, choose **Post opening balances**. If there is a difference, look for a missing balance first. You can also put the difference in an equity account.

## Correct them later

Choose **Opening balances** again, then **Undo opening balances**. This works until a payment or a bank reconciliation uses them.

To take back a whole import, choose **Import**, then **Undo it** under **Last import**. This removes the accounts, contacts and balances it added and puts back the contact details it changed. Anything you used or corrected since stays, and Ledger names it.

## Good to know

- Account 3900 holds the other side of the unpaid items and returns to zero by itself.
- Importing again later adds new accounts and contacts, and shows contact details that changed in the other system. It keeps what you corrected here. Balances come in once.
- Inactive customers and vendors in a file are left out.
- US dollars only.
