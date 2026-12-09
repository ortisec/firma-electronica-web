# ruff: noqa: E501

from html import escape

from app.services.email import OutgoingEmail


def build_signing_email(
    *,
    recipient_email: str,
    document_filename: str,
    page_count: int,
    recipient_name: str | None,
    signer_url: str,
    expires_at: str,
    sender_name: str,
) -> OutgoingEmail:
    name = (recipient_name or "").strip()
    greeting = f"Hola {name}," if name else "Hola,"
    subject = f"Firma pendiente: {document_filename}"

    text = "\n".join(
        [
            greeting,
            "",
            f'{sender_name} le invito a firmar el documento "{document_filename}" '
            f"({page_count} paginas).",
            "",
            "Abra este enlace para revisarlo y firmarlo:",
            signer_url,
            "",
            f"El enlace vence el {expires_at} y solo puede usarse una vez.",
            "",
            "Si no esperaba este mensaje, puede ignorarlo.",
        ]
    )

    html = f"""\
<!doctype html>
<html lang="es">
  <body style="margin:0;padding:24px;background:#f4f4f4;font-family:Helvetica,Arial,sans-serif;color:#111;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fff;border:1px solid #ddd;">
      <tr>
        <td style="padding:24px 28px;border-bottom:1px solid #ddd;">
          <p style="margin:0;font-size:11px;letter-spacing:.18em;text-transform:uppercase;color:#777;">Firma electronica</p>
        </td>
      </tr>
      <tr>
        <td style="padding:28px;">
          <p style="margin:0 0 16px;font-size:15px;">{escape(greeting)}</p>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
            {escape(sender_name)} le invito a firmar el documento
            <strong>{escape(document_filename)}</strong> ({page_count} paginas).
          </p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;">
            Abra el enlace para revisarlo y firmarlo. Solo puede usarse una vez.
          </p>
          <p style="margin:0 0 24px;">
            <a href="{escape(signer_url)}" style="display:inline-block;background:#111;color:#fff;padding:12px 20px;text-decoration:none;font-size:13px;letter-spacing:.08em;text-transform:uppercase;">Revisar y firmar</a>
          </p>
          <p style="margin:0 0 8px;font-size:12px;line-height:1.6;color:#555;">
            El enlace vence el {escape(expires_at)}. Si el boton no funciona, copie esta direccion:
          </p>
          <p style="margin:0;font-size:12px;line-height:1.6;word-break:break-all;color:#111;">{escape(signer_url)}</p>
        </td>
      </tr>
      <tr>
        <td style="padding:18px 28px;border-top:1px solid #ddd;">
          <p style="margin:0;font-size:11px;color:#777;">Si no esperaba este mensaje, puede ignorarlo.</p>
        </td>
      </tr>
    </table>
  </body>
</html>
"""

    return OutgoingEmail(
        to=recipient_email,
        subject=subject,
        text=text,
        html=html,
    )
