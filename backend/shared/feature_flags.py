"""
Feature flag system with 60-second in-memory cache.
All flags are stored as DynamoDB items under PK=CONFIG#FEATURE_FLAGS.

Usage:
    from shared.feature_flags import get_flag
    from shared.constants import FeatureFlag

    if not get_flag(FeatureFlag.BROKER_SUBMISSIONS):
        raise FeatureDisabledError(FeatureFlag.BROKER_SUBMISSIONS)
"""
from __future__ import annotations

import time

import boto3
from boto3.dynamodb.conditions import Key

from shared.constants import TABLE_NAME, FeatureFlag

# ── Cache ─────────────────────────────────────────────────────────────────────

_cache: dict[str, bool] = {}
_cache_loaded_at: float = 0.0
_CACHE_TTL_SECONDS = 60

# Default values when flag is not found in DynamoDB (safe defaults: most features on)
_DEFAULTS: dict[str, bool] = {
    FeatureFlag.BROKER_SUBMISSIONS: True,
    FeatureFlag.USER_REGISTRATION:  True,
    FeatureFlag.GOOGLE_LOGIN:       True,
    FeatureFlag.ALERTS:             True,
    FeatureFlag.MAP_VIEW:           True,
}


def _load_all_flags() -> None:
    """Query all feature flags from DynamoDB and populate the cache."""
    global _cache, _cache_loaded_at
    table = boto3.resource("dynamodb").Table(TABLE_NAME)
    response = table.query(
        KeyConditionExpression=Key("PK").eq("CONFIG#FEATURE_FLAGS")
    )
    flags = {}
    for item in response.get("Items", []):
        flag_name = item["SK"].replace("FLAG#", "")
        flags[flag_name] = bool(item.get("is_enabled", True))
    _cache = flags
    _cache_loaded_at = time.time()


def get_flag(flag: FeatureFlag | str, default: bool | None = None) -> bool:
    """
    Return the current value of a feature flag.
    Reloads all flags from DynamoDB if the cache is older than 60 seconds.
    """
    global _cache, _cache_loaded_at
    if time.time() - _cache_loaded_at > _CACHE_TTL_SECONDS:
        try:
            _load_all_flags()
        except Exception:
            # On DynamoDB failure, use existing cache (or defaults) — don't crash
            pass

    flag_name = flag.value if isinstance(flag, FeatureFlag) else flag
    if flag_name in _cache:
        return _cache[flag_name]
    if default is not None:
        return default
    return _DEFAULTS.get(flag_name, True)


def invalidate_cache() -> None:
    """Force cache reload on next get_flag() call. Call after updating a flag."""
    global _cache_loaded_at
    _cache_loaded_at = 0.0
