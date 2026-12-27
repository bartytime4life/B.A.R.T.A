# Use it from other devices

At first only the PC that runs the app can open it. This guide opens it to your team's computers, tablets and phones, over an encrypted connection.

![Purchasing Manager on three phones: the overview, an order and receiving](../images/phones.png)

> [!NOTE]
> This part needs someone who is comfortable with networks and certificates. Allow about an hour. Nothing here is needed if everyone works at the same PC.

## How it works

One PC runs the app and keeps the records. The others only need a browser. There is nothing to install on them, and everyone sees the same figures: a change shows up on every screen within about two seconds. If you have a record open at that moment, a note tells you, and the new figures appear when you close it.

Keep that PC switched on during working hours. Don't start a second copy of the app for another person, and don't put the records on a network drive.

## Before you begin

You need three things:

1. **The first Admin account**, created on the PC itself. The app refuses to open to others before that.
2. **A fixed address** for the PC in your network, such as `192.168.1.10`, and a name that points to it, such as `purchasing.example.com`. Your router or DNS service sets both.
3. **A certificate** for that name which your devices trust. The app won't open to other devices without encryption, because passwords would be readable on the network.

## Way 1: let the app do it

Open Notepad, paste this with your own values and save it on the desktop as `Start purchasing.cmd`. Choose **Save as type: All files**, so that the name doesn't end in `.txt`.

```bat
@echo off
set "PUBLIC_ORIGIN=https://purchasing.example.com:8443"
set "TEAM_IP=192.168.1.10"
set "TLS_CERT=C:\certs\fullchain.pem"
set "TLS_KEY=C:\certs\private-key.pem"
call "%LOCALAPPDATA%\Programs\Business Suite\Purchasing Manager\Launch.cmd"
```

If you installed the app somewhere else, change the last line. [Close the app](install.md#open-and-close-the-app), then start it with this file from now on, not from the Start menu. Its window shows `Team access` with the address. The usual address on the PC itself keeps working, and an automatic update keeps these values.

Then allow that port in the Windows firewall, for private networks only. Neither the installer nor the app does this for you.

> [!IMPORTANT]
> Don't set these names for your whole Windows account. Shipping & Receiving reads `PUBLIC_ORIGIN` too, and needs an address of its own.

## Way 2: put a web server in front

If you already have a web server that handles certificates, such as Caddy, let it pass requests on to `127.0.0.1:4320`. Start the app with the same kind of file, but with only the `PUBLIC_ORIGIN` line, set to the exact address people type. Leave the browser's `Host` and `Origin` headers as they are.

For the whole suite this is the better way, because one web server can serve every app. The [Sales guide](https://github.com/bartytime4life/B.A.R.T.A/blob/main/apps/Sales/docs/companions.md#private-access) has a complete example.

## From outside the building

Use a VPN rather than opening the app to the internet. Your team connects to the VPN first and then uses the same address. If suppliers should reach their portal, ask someone who looks after your network to set up the access and keep it to the people you invite.

## On a phone

The pages adjust to a small screen. Open the menu with the button at the top left. **Scan barcode** can use the phone's camera, as long as the connection is encrypted, which it is here.

You can add the page to the home screen from the browser's menu, so that it is one tap away.

## If it doesn't open

| What you see | What to check |
| --- | --- |
| The page never loads | The firewall, the PC's address, and whether the app is running. |
| A certificate warning | The certificate must be for this exact name, and trusted by the device. Don't click past the warning. |
| An empty page with error 403 | The address must be exactly the one in `PUBLIC_ORIGIN`. |
| Signing in does nothing, or **Unrecognized origin** | The web server in front changes the `Origin` header. Leave it as it is. |
| The app doesn't start and mentions `PUBLIC_ORIGIN` | It must start with `https://` and must not end with a slash. |
