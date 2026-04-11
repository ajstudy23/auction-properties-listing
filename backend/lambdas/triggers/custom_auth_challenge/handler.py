"""
Custom Auth Challenge Lambda — handles all three Cognito custom auth triggers:
  - DefineAuthChallenge: decide what challenge to issue
  - CreateAuthChallenge: generate the OTP and send SMS
  - VerifyAuthChallengeResponse: validate the submitted OTP

This enables phone OTP as a primary login method (passwordless).
"""
from __future__ import annotations

import hmac
import os
import random
import string
import time

import boto3

from shared.middleware import logger

_sns = boto3.client("sns")
_ssm = boto3.client("ssm")

OTP_LENGTH   = 6
OTP_TTL_SECS = 300  # 5 minutes


@logger.inject_lambda_context(log_event=False)
def handler(event: dict, context) -> dict:
    trigger = event.get("triggerSource", "")
    logger.info("Custom auth trigger", trigger=trigger)

    if trigger.startswith("DefineAuthChallenge"):
        return _define_challenge(event)
    elif trigger.startswith("CreateAuthChallenge"):
        return _create_challenge(event)
    elif trigger.startswith("VerifyAuthChallengeResponse"):
        return _verify_challenge(event)

    return event


# ── DefineAuthChallenge ────────────────────────────────────────────────────────

def _define_challenge(event: dict) -> dict:
    sessions = event.get("request", {}).get("session", [])

    # No session yet → issue a CUSTOM_CHALLENGE (OTP)
    if not sessions:
        event["response"]["challengeName"]          = "CUSTOM_CHALLENGE"
        event["response"]["issueTokens"]             = False
        event["response"]["failAuthentication"]      = False
        return event

    last = sessions[-1]

    # User answered correctly → issue tokens
    if last.get("challengeResult") is True:
        event["response"]["issueTokens"]        = True
        event["response"]["failAuthentication"] = False
        return event

    # Too many failed attempts (3 max) → fail
    if len(sessions) >= 3:
        event["response"]["issueTokens"]        = False
        event["response"]["failAuthentication"] = True
        return event

    # Still within attempts → re-issue challenge
    event["response"]["challengeName"]     = "CUSTOM_CHALLENGE"
    event["response"]["issueTokens"]       = False
    event["response"]["failAuthentication"] = False
    return event


# ── CreateAuthChallenge ───────────────────────────────────────────────────────

def _create_challenge(event: dict) -> dict:
    phone = event.get("request", {}).get("userAttributes", {}).get("phone_number")
    if not phone:
        logger.error("CreateAuthChallenge: no phone number on user")
        return event

    otp = _generate_otp()
    expiry = str(int(time.time()) + OTP_TTL_SECS)

    # Send OTP via SNS SMS
    try:
        _sns.publish(
            PhoneNumber=phone,
            Message=f"Your Auction Properties login code is: {otp}. Valid for 5 minutes.",
            MessageAttributes={
                "AWS.SNS.SMS.SMSType": {
                    "DataType": "String",
                    "StringValue": "Transactional",
                }
            },
        )
        logger.info("OTP SMS sent", phone=phone[-4:])  # log only last 4 digits
    except Exception as exc:
        logger.error("Failed to send OTP SMS", error=str(exc))

    # Store OTP hash in private challenge metadata (never sent to client)
    otp_hash = _hash_otp(otp)
    event["response"]["publicChallengeParameters"]  = {"phone": phone[-4:]}
    event["response"]["privateChallengeParameters"] = {
        "otp_hash": otp_hash,
        "expiry":   expiry,
    }
    event["response"]["challengeMetadata"] = f"PHONE_OTP:{expiry}"
    return event


# ── VerifyAuthChallengeResponse ────────────────────────────────────────────────

def _verify_challenge(event: dict) -> dict:
    private  = event.get("request", {}).get("privateChallengeParameters", {})
    submitted = event.get("request", {}).get("challengeAnswer", "")

    stored_hash = private.get("otp_hash", "")
    expiry      = int(private.get("expiry", 0))

    # Check expiry
    if time.time() > expiry:
        logger.info("OTP expired")
        event["response"]["answerCorrect"] = False
        return event

    # Constant-time comparison
    submitted_hash = _hash_otp(submitted.strip())
    correct = hmac.compare_digest(submitted_hash, stored_hash)
    event["response"]["answerCorrect"] = correct
    return event


# ── Helpers ───────────────────────────────────────────────────────────────────

def _generate_otp() -> str:
    return "".join(random.choices(string.digits, k=OTP_LENGTH))


def _hash_otp(otp: str) -> str:
    import hashlib
    secret = os.environ.get("OTP_SECRET", "auction-properties-otp-salt")
    return hashlib.sha256(f"{secret}{otp}".encode()).hexdigest()
