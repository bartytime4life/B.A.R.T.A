# Put it on GoDaddy

This runs the app on [GoDaddy Node.js Hosting](https://www.godaddy.com/hosting/nodejs), so your team can open it over the internet. Records go in GoDaddy's MySQL database, because files saved on the host can be lost in an update.

1. In the [Node.js Hosting dashboard](https://setup.godaddy.com/nodejs), add an app. Upload a ZIP of the `apps/Maintenance` folder without `node_modules`. The folder's own files have to be at the top of the ZIP.
2. Turn on the MySQL database. GoDaddy passes its details to the app.
3. Add these secrets. The first start needs the first one.

   | Secret | Value |
   | --- | --- |
   | `CMMS_USERS` | The first owner and a password of 14 or more characters, such as `{"pat":"a long password only Pat knows"}`. Remove it once you have signed in, and add everyone else under **People** |
   | `CMMS_ZONE` | Your time zone, if it isn't America/Chicago |
   | `CMMS_ORIGIN` | The published https address without a slash at the end. Set it before you print QR labels |

4. Deploy, then open the preview address and sign in. If the app doesn't start and its log asks for the database's public key, run this in GoDaddy's database page, save the result as a secret named `DB_PUBLIC_KEY`, and deploy again:

   ```sql
   SHOW STATUS LIKE 'Caching_sha2_password_rsa_public_key';
   ```

5. Publish when you are happy with it. That needs a free app slot in a GoDaddy Web Hosting plan. Previews are removed after 30 days.

## Before you rely on it

- The preview and the published app share one database. A change in the preview is a change to the real records.
- Anyone on the internet can reach the sign-in page. Use long, unique passwords. Everyone who signs in can change every record.
- A restart or update signs everyone out. The records stay, but unfinished forms aren't kept.
- **Central Storage Backup doesn't cover the hosted copy.** Export the database from GoDaddy regularly. That is your backup.
- The hosted copy starts empty. Records from your own computer aren't moved across.
- [Workflow](suite.md) and [Training](suite.md#check-training) must be reachable from the host over https. Ones on your own computer can't be.
- Local AI, including **Ask Qwen**, needs Ollama on the same computer, so it doesn't answer there.

Another host works the same way if it uses https and sets `PORT` and the `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD` values.
