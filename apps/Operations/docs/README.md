# Operations guides

<p align="center"><a href="tour.md"><img src="assets/hero.png" alt="Operations. See where your orders, deliveries and bills disagree. The review queue is open beside a vendor bill that asks for more than was received. Sample data." width="100%"></a></p>

**Operations** reads the records your production, purchasing, shipping and accounting apps share, and lists what disagrees. It runs on one Windows or Linux computer that you control. It never changes a record.

**[Read the two-page brief](Operations-brief.pdf)** · [Start with the tour](tour.md) · [Install it](install.md) · [Get help](troubleshooting.md)

<table>
<tr>
<td width="25%" valign="top"><h3>Deciding</h3>
<a href="tour.md">Product tour</a><br>
<a href="gallery.md">Data gallery</a><br>
<a href="demo.md">Demo and pilot plan</a><br>
<a href="faq.md">Questions before you choose</a><br>
<a href="suite.md">The Business Suite</a><br>
<a href="security.md">Security and privacy</a></td>
<td width="25%" valign="top"><h3>Setting up</h3>
<a href="install.md">Install and launch</a><br>
<a href="connect.md">Connect the suite</a><br>
<a href="settings.md">Settings</a><br>
<a href="install.md#updates">Updates</a><br>
<a href="backups.md">Backups and drafts</a><br>
<a href="uninstall.md">Move or uninstall</a></td>
<td width="25%" valign="top"><h3>Using it</h3>
<a href="user-guide.md">Review a shift</a><br>
<a href="reports.md">Metrics and reports</a><br>
<a href="checks.md">The 23 checks</a><br>
<a href="how-it-works.md">How it works</a><br>
<a href="troubleshooting.md">Troubleshooting</a><br>
<a href="glossary.md">Glossary</a></td>
<td width="25%" valign="top"><h3>Behind it</h3>
<a href="history.md">Project history</a><br>
<a href="verification.md">Tests against the real apps</a><br>
<a href="development.md">Development</a><br>
<a href="alignment/README.md">Shared file contract</a></td>
</tr>
</table>

## Follow one bill through the app

<p align="center"><img src="assets/walkthrough.gif" alt="A bill for 42 wheels is opened from the review queue, followed through its order, delivery and receipt, then the outbound sales and the check results are shown. Sample data." width="860"></p>

## What one review comes down to

<p><picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/review-numbers-dark.png">
  <img alt="One review of the sample business. 54 files are checked byte for byte. They hold 84 record changes from four apps, which make 65 current records linked by number. 6 of them need a look, each with an owner and a next step." src="assets/review-numbers-light.png" width="860">
</picture></p>

The numbers come from the fictional bicycle maker built into the app. [More charts, each with its table](gallery.md)

## Try it in two minutes

1. [Download Operations](https://github.com/bartytime4life/B.A.R.T.A/archive/refs/heads/main.zip). On Windows, right-click the ZIP, choose **Properties**, tick **Unblock** and select **OK**.
2. Extract it and open its `apps/Operations` folder. Double-click **Demo.cmd** on Windows, or run `node server.mjs --demo` on Linux with Node.js 24 or newer.
3. Open [127.0.0.1:4350](http://127.0.0.1:4350/) and follow the [two-minute review](tour.md#try-it-yourself-a-two-minute-review).

It needs no account and saves nothing. When you are ready, [install it for real](install.md).

## Help inside the app

- Select **?** at the top of any screen for a short guide, then **Open full help**. It opens at [127.0.0.1:4350/help](http://127.0.0.1:4350/help) while Operations is running and needs no internet.
- Run `node server.mjs --help` for the command-line options.

## Ask a question

Open an [issue on GitHub](https://github.com/bartytime4life/B.A.R.T.A/issues). Issues are public, so leave out names, prices and screenshots of your own records. The sample data is a good way to show a problem.

For setup help or a version for your business, contact [Barta AI Solutions](https://bartaaisolutions.com).
