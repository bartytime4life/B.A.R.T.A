"""One encrypted SMTP delivery. The parent passes settings and message over stdin."""
import json
import smtplib
import ssl
import sys
from email.message import EmailMessage
from email.utils import formatdate, make_msgid


def deliver(data):
    msg = EmailMessage()
    msg["From"], msg["To"] = data["from"], data["to"]
    msg["Subject"] = data["subject"]
    msg["Date"], msg["Message-ID"] = formatdate(), make_msgid()
    msg.set_content(data["text"])
    context = ssl.create_default_context()
    server = (data["host"], data["port"])
    implicit = data["port"] == 465
    with (smtplib.SMTP_SSL(*server, timeout=15, context=context) if implicit
          else smtplib.SMTP(*server, timeout=15)) as smtp:
        if not implicit:
            smtp.starttls(context=context)
        smtp.login(data["user"], data["password"])
        smtp.send_message(msg)


if __name__ == "__main__":
    deliver(json.load(sys.stdin.buffer))
