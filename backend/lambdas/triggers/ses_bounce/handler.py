"""
SES Bounce/Complaint handler.
Triggered by SNS when SES records a bounce or complaint on a sent email.
Logs the event and marks the user's email as undeliverable if it hard-bounces.
"""
from __future__ import annotations

import json

import boto3

from shared.constants import TABLE_NAME, GSI_USER_EMAIL
from shared.middleware import logger

_dynamodb = boto3.resource("dynamodb")


@logger.inject_lambda_context(log_event=False)
def handler(event: dict, context) -> None:
    for record in event.get("Records", []):
        try:
            sns_message = json.loads(record.get("Sns", {}).get("Message", "{}"))
            notification_type = sns_message.get("notificationType", "")

            if notification_type == "Bounce":
                _handle_bounce(sns_message)
            elif notification_type == "Complaint":
                _handle_complaint(sns_message)
            else:
                logger.info("Unhandled SES notification", type=notification_type)
        except Exception:
            logger.exception("Error processing SES event record")


def _handle_bounce(message: dict) -> None:
    bounce = message.get("bounce", {})
    bounce_type = bounce.get("bounceType", "")
    recipients  = bounce.get("bouncedRecipients", [])

    for recipient in recipients:
        email = recipient.get("emailAddress", "")
        logger.warning("SES bounce", email=email[-4:], type=bounce_type)

        # Only suppress hard bounces (Permanent) — transient bounces may self-heal
        if bounce_type == "Permanent":
            _suppress_email(email, reason="hard_bounce")


def _handle_complaint(message: dict) -> None:
    complaint = message.get("complaint", {})
    recipients = complaint.get("complainedRecipients", [])

    for recipient in recipients:
        email = recipient.get("emailAddress", "")
        logger.warning("SES complaint", email=email[-4:])
        _suppress_email(email, reason="complaint")


def _suppress_email(email: str, reason: str) -> None:
    """Mark the user's email_suppressed flag in DynamoDB to stop future sends."""
    table = _dynamodb.Table(TABLE_NAME)
    try:
        # Look up user by email via GSI5
        resp = table.query(
            IndexName=GSI_USER_EMAIL,
            KeyConditionExpression=boto3.dynamodb.conditions.Key("GSI5PK").eq(
                f"EMAIL#{email.lower()}"
            ),
            Limit=1,
        )
        items = resp.get("Items", [])
        if not items:
            logger.info("No user found for suppressed email", reason=reason)
            return

        user = items[0]
        table.update_item(
            Key={"PK": user["PK"], "SK": user["SK"]},
            UpdateExpression="SET email_suppressed = :v, email_suppress_reason = :r",
            ExpressionAttributeValues={":v": True, ":r": reason},
        )
        logger.info("User email suppressed", user_id=user.get("user_id"), reason=reason)
    except Exception:
        logger.exception("Failed to suppress email", email=email[-4:])
