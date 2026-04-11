"""SES email sending helpers."""
from __future__ import annotations

import boto3

from shared.constants import FROM_EMAIL, ALERT_EMAIL

_ses = boto3.client("ses")


def send_email(
    to: str | list[str],
    subject: str,
    html_body: str,
    text_body: str | None = None,
    reply_to: str | None = None,
    from_address: str | None = None,
) -> str:
    """
    Send a transactional email via SES.
    Returns the SES MessageId.
    """
    recipients = [to] if isinstance(to, str) else to
    message: dict = {
        "Subject": {"Data": subject, "Charset": "UTF-8"},
        "Body": {
            "Html": {"Data": html_body, "Charset": "UTF-8"},
        },
    }
    if text_body:
        message["Body"]["Text"] = {"Data": text_body, "Charset": "UTF-8"}

    kwargs: dict = {
        "Source": from_address or FROM_EMAIL,
        "Destination": {"ToAddresses": recipients},
        "Message": message,
    }
    if reply_to:
        kwargs["ReplyToAddresses"] = [reply_to]

    response = _ses.send_email(**kwargs)
    return response["MessageId"]


def send_enquiry_confirmation(user_email: str, user_name: str, property_title: str) -> None:
    send_email(
        to=user_email,
        subject=f"Your enquiry for '{property_title}' has been received",
        html_body=f"""
        <p>Hi {user_name or 'there'},</p>
        <p>Thank you for your enquiry about <strong>{property_title}</strong>.</p>
        <p>Our team will review your enquiry and get back to you within 2 business days.</p>
        <p>— Auction Properties Team</p>
        """,
    )


def notify_admin_new_enquiry(
    enquiry_id: str,
    property_title: str,
    user_email: str,
    message: str,
) -> None:
    send_email(
        to=ALERT_EMAIL,
        subject=f"[New Enquiry] {property_title}",
        html_body=f"""
        <p><strong>New enquiry received</strong></p>
        <table>
          <tr><td>Enquiry ID</td><td>{enquiry_id}</td></tr>
          <tr><td>Property</td><td>{property_title}</td></tr>
          <tr><td>From</td><td>{user_email}</td></tr>
          <tr><td>Message</td><td>{message}</td></tr>
        </table>
        """,
    )


def send_submission_status_email(
    broker_email: str,
    broker_name: str,
    property_title: str,
    status: str,
    admin_notes: str | None = None,
) -> None:
    if status == "approved":
        subject = f"Your property listing '{property_title}' has been approved"
        body = f"<p>Hi {broker_name or 'there'},</p><p>Your submission has been approved and is now live on the platform.</p>"
    else:
        subject = f"Your property listing '{property_title}' needs revision"
        body = f"<p>Hi {broker_name or 'there'},</p><p>Your submission was not approved.</p>"
        if admin_notes:
            body += f"<p><strong>Reason:</strong> {admin_notes}</p>"
        body += "<p>Please revise and resubmit.</p>"

    send_email(to=broker_email, subject=subject, html_body=body)
