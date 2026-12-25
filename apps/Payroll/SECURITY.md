# Security

Payroll holds names, wages and tax details. Never put real records, exports or passwords in this repository. It is public.

- **Not stored:** Social Security numbers and bank account numbers.
- **Local by default:** the server listens on 127.0.0.1 only.
- **Accounts:** passwords are hashed with scrypt. Roles are checked on the server for every action.
- **Recovery codes:** an owner can make one, and has to enter the password to do so. Only a SHA-256 fingerprint is stored. A code works once, ends every open session of that owner and is recorded in the history. Turning an owner off cancels it.
- **Two people:** whoever helped prepare a payroll can't approve it. That includes anyone who entered pay, tax details or a deduction that it uses for the first time, or ended a deduction since the last one. The exception is when an owner turned on sole-operator mode, which is recorded on the payroll.
- **Records stay:** database triggers block changes to approved payrolls. Someone with access to the file itself can still alter it, so protect the computer.
- **History:** each change and export is recorded with the person and time.
- **Requests from other sites** are refused, and a strict content policy blocks outside scripts.
- **Workflow** gets a payroll number and a due date, nothing else.
- **No drafts:** unsaved forms are never stored in the browser or sent to the suite's draft folder.
- **Not encrypted by the app:** the database, exports and backups. Use disk encryption and delete exports you no longer need.

Report a problem privately through the repository's **Security** tab if reporting is turned on there. Do not include real payroll records.
