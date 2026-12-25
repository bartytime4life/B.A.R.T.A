# Security and privacy

- **Accounts.** Passwords have at least 10 characters and are stored as salted scrypt hashes. Start codes are stored as hashes, work once and end after two weeks. An administrator can make a recovery code by entering the password. It is stored as a hash, works once, has no end date and stops working when the account is closed. Eight wrong tries for one name bring a pause of a minute. Sessions last eight hours and end when an account is closed or its password changes.
- **Network.** The portal listens on its own computer only. Others come in through a private HTTPS address that you set up. It checks the address and origin of each request.
- **What people see is decided on the server.** An entry for another site isn't sent to the browser at all. The same goes for its files.
- **Uploads.** Pictures are recognized by their content. Other files are only offered as downloads. There is no virus scan.
- **No outside requests.** Pages load no fonts, scripts or trackers from elsewhere. The portal itself contacts Workflow and your mail server only after you connect them, and looks on its own computer for the other apps.
- **Workflow tasks** hold the section's name and a short number. Names, titles and words stay in the portal.
- **E-mail** about requests holds the section's name. An alert is sent with its full text, so write nothing private in one. The connection to the mail server is encrypted, or nothing is sent.
- **Passwords for Workflow and the mail server** are environment variables of the account that runs the portal. They are never stored in the records, the setup file or a backup.
- **On the disk**, records aren't encrypted. Use disk encryption, and limit who can sign in to that computer. Backups aren't encrypted either, neither the portal's own nor those of the Business Suite, which can also be copied to a cloud folder.
- **No drafts.** Unsaved forms are never stored in the browser or sent to the suite's draft folder.

## What anonymous means here

**Speak up** and entries sent with **Leave my name out** are stored without a name, and with the day but no time. The history doesn't mention them. The sender's code is the only link back, and the pages never show it to the people who read the reports.

**Pulse check** stores that you answered and what was answered as two separate records without a link or a time. Results appear from five answers, or more if you set it higher.

A report without a name never becomes a Workflow task or an e-mail, because either would show when it was sent.

This has limits. Tell people about them:

- The words can give someone away. So can being the only person who knew.
- Someone who watches the results before and after one person answers may guess that answer.
- Whoever runs the computer or a proxy in front of it could record who connects and when. The portal keeps no such log. Your proxy might.
- Backups made between two answers can be compared. With the Business Suite there is one every day and more when apps start, and they are kept until someone deletes them.
- Administrators can read all reports. If a report could be about an administrator, offer an outside line too, and say so in the introduction of the section.

## Reporting a problem

Don't put employee records or passwords in a public issue. Describe the steps with the sample company.
