"""
Cognito PostConfirmation trigger.
Fires after a user confirms signup (email OTP) or a Google OAuth first-login.
Creates the USER record in DynamoDB and assigns the default RETAIL_BUYER group.
"""
from __future__ import annotations

import boto3
from botocore.exceptions import ClientError

from shared.constants import TABLE_NAME, Role
from shared.dynamodb import gsi5
from shared.middleware import logger

_dynamodb = boto3.resource("dynamodb")
_cognito  = boto3.client("cognito-idp")


@logger.inject_lambda_context(log_event=False)
def handler(event: dict, context) -> dict:
    trigger_source = event.get("triggerSource", "")

    # Only act on sign-up confirmation, not on forgot-password confirmation
    if trigger_source not in (
        "PostConfirmation_ConfirmSignUp",
        "PostConfirmation_ConfirmForgotPassword",
    ):
        return event

    if "PostConfirmation_ConfirmSignUp" not in trigger_source:
        return event

    attrs  = event.get("request", {}).get("userAttributes", {})
    sub    = attrs.get("sub", "")
    email  = attrs.get("email", "").lower()
    name   = attrs.get("name", "")
    phone  = attrs.get("phone_number", "")
    city   = attrs.get("custom:city", "")
    pool_id = event["userPoolId"]

    if not sub:
        logger.error("PostConfirmation: missing sub attribute")
        return event

    # Honour the role chosen at signup; default to RETAIL_BUYER
    requested_role = attrs.get("custom:role", "").upper()
    allowed_signup_roles = {Role.RETAIL_BUYER.value, Role.BROKER.value, Role.INVESTOR.value}
    role = Role(requested_role) if requested_role in allowed_signup_roles else Role.RETAIL_BUYER

    now = _now()

    item = {
        "PK": f"USER#{sub}",
        "SK": "PROFILE",
        "entity_type": "USER",
        "user_id": sub,
        "email": email,
        "full_name": name,
        "phone": phone,
        "role": role.value,
        "city": city,
        "state": "",
        "is_active": True,
        "created_at": now,
        "updated_at": now,
        **gsi5(email, sub),
    }

    table = _dynamodb.Table(TABLE_NAME)
    try:
        # Idempotent: only create if the item doesn't already exist
        table.put_item(
            Item=item,
            ConditionExpression="attribute_not_exists(PK)",
        )
        logger.info("User record created", user_id=sub, email=email)
    except ClientError as exc:
        if exc.response["Error"]["Code"] == "ConditionalCheckFailedException":
            logger.info("User record already exists (idempotent skip)", user_id=sub)
        else:
            logger.exception("Failed to create user record", user_id=sub)
            raise

    # Add user to their chosen Cognito group
    try:
        _cognito.admin_add_user_to_group(
            UserPoolId=pool_id,
            Username=sub,
            GroupName=role.value,
        )
    except ClientError as exc:
        # Non-fatal: user might already be in the group
        logger.warning("Could not add user to group", user_id=sub, error=str(exc))

    return event


def _now() -> str:
    from datetime import datetime, timezone
    return datetime.now(timezone.utc).isoformat()
