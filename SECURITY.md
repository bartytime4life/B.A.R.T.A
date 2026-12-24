# Security and privacy

Product Support holds names, contact details and what customers wrote. Never put real records, downloads or passwords in this repository. It is public.

- **Local by default:** the server listens on 127.0.0.1 only.
- **Accounts:** passwords are hashed with scrypt, sign-in tries are limited, and roles are checked on the server for every change. Everyone with an account can read all cases and customers.
- **Requests from other sites** are refused, and a strict content policy blocks outside scripts.
- **No lost work:** if two people edit the same record, the second is told instead of overwriting the first.
- **History:** changes and downloads are recorded with the person and time, using record numbers instead of customer names.
- **Erasing:** an owner can erase a customer. Backups keep the old record for a while. [Limits](docs/limits.md)
- **Not encrypted by the app:** the database, backups and downloads. Use disk encryption, such as BitLocker.
- **Don't write down** card numbers, passwords or medical details in a case.

Report a problem privately through the repository's **Security** tab if reporting is turned on there. Don't include real customer records.
