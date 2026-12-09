import logging
import smtplib
from dataclasses import dataclass
from email.message import EmailMessage

from app.core.config import Settings, get_settings

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class OutgoingEmail:
    to: str
    subject: str
    text: str
    html: str


def send_email(message: OutgoingEmail, *, settings: Settings | None = None) -> bool:
    """Envia un correo por SMTP. Devuelve False si no hay SMTP configurado."""

    settings = settings or get_settings()
    if not settings.smtp_host:
        logger.info("SMTP no configurado; se omite el correo a %s", message.to)
        return False

    email = EmailMessage()
    email["From"] = settings.smtp_from
    email["To"] = message.to
    email["Subject"] = message.subject
    email.set_content(message.text)
    email.add_alternative(message.html, subtype="html")

    if settings.smtp_ssl:
        client: smtplib.SMTP = smtplib.SMTP_SSL(
            settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout
        )
    else:
        client = smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=settings.smtp_timeout)

    try:
        if settings.smtp_starttls and not settings.smtp_ssl:
            client.starttls()
        if settings.smtp_user:
            client.login(settings.smtp_user, settings.smtp_password)
        client.send_message(email)
    finally:
        try:
            client.quit()
        except smtplib.SMTPException:
            client.close()

    logger.info("Correo enviado a %s (%s)", message.to, message.subject)
    return True
