"""Run with python -B test/notify_test.py. Never connects to a mail server."""
import sys
from pathlib import Path
from unittest import TestCase, main
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "lib"))
from notify import deliver


class MailDelivery(TestCase):
    def test_encrypted_submission(self):
        for port in (465, 587):
            with self.subTest(port=port), patch("smtplib.SMTP") as plain, patch("smtplib.SMTP_SSL") as secure:
                deliver({"host": "smtp.example.test", "port": port, "user": "test", "password": "fictional",
                         "from": "sender@example.test", "to": "lead@example.test",
                         "subject": "Workflow #1", "text": "Awaiting review"})
                transport = secure if port == 465 else plain
                server = transport.return_value.__enter__.return_value
                if port == 587:
                    self.assertEqual(server.method_calls[0][0], "starttls")
                    secure.assert_not_called()
                else:
                    self.assertTrue(secure.call_args.kwargs["context"].check_hostname)
                    plain.assert_not_called()
                server.login.assert_called_once_with("test", "fictional")
                message = server.send_message.call_args.args[0]
                self.assertEqual(str(message["To"]), "lead@example.test")
                self.assertEqual(message.get_content().strip(), "Awaiting review")


if __name__ == "__main__":
    main()
