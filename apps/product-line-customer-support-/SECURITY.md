# Security and privacy

Product Support holds names, contact details and what customers wrote. Never put real records, downloads or passwords in this repository. It is public.

- **Local by default:** the server listens on 127.0.0.1 only.
- **Accounts:** passwords are hashed with scrypt, sign-in tries are limited, and roles are checked on the server for every change. Everyone with an account can read all cases and customers.
- **Recovery codes:** an owner can make one, and has to enter the password to do so. Only a SHA-256 fingerprint is stored. A code works once, ends every open session of that owner and is recorded in the history. Turning an owner off cancels it.
- **Requests from other sites** are refused, and a strict content policy blocks outside scripts.
- **Other apps:** it only reads the shared folder, and leaves out addresses, prices and costs. Workflow gets a case number and a date, never a customer. The Workflow password is a setting on this computer and is never shown.
- **Ask AI** sends the question and the text shown with it to Ollama on the same computer, and refuses models that run in the cloud. The app keeps no copy. What a customer wrote is treated as a record, not as an instruction, but a person still has to check every answer. [Ask AI](docs/assistant.md)
- **No lost work:** if two people edit the same record, the second is told instead of overwriting the first.
- **History:** changes and downloads are recorded with the person and time, using record numbers instead of customer names.
- **Erasing:** an owner can erase a customer. Their number in Ledger is kept, so that they aren't offered again. Backups keep the old record for a while. [Limits](docs/limits.md)
- **Not encrypted by the app:** the database, backups and downloads. Use disk encryption, such as BitLocker.
- **Don't write down** card numbers, passwords or medical details in a case.

Report a problem privately through the repository's **Security** tab if reporting is turned on there. Don't include real customer records.
