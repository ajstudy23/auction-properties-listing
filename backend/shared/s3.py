"""S3 presigned URL helpers for property image, video, and document upload/download."""
from __future__ import annotations

import os
from urllib.parse import quote

import boto3
from botocore.config import Config

from shared.constants import MEDIA_BUCKET, MEDIA_CDN

# boto3 with only region_name set still generates presigned URLs pointing at
# the *global* endpoint (bucket.s3.amazonaws.com).  For buckets outside
# us-east-1, the global endpoint returns a 301 redirect to the regional
# endpoint; browsers refuse to follow that redirect on cross-origin PUT
# requests, so the CORS preflight fails with no Allow-Origin header.
#
# Fix: set endpoint_url to the regional S3 endpoint AND use virtual-hosted
# addressing so the generated URL is
#   https://bucket.s3.ap-south-1.amazonaws.com/key?...
# which goes directly to the correct regional endpoint — no redirect, CORS
# headers returned normally.
_region = os.environ.get("AWS_DEFAULT_REGION", "ap-south-1")
_s3 = boto3.client(
    "s3",
    region_name=_region,
    endpoint_url=f"https://s3.{_region}.amazonaws.com",
    config=Config(s3={"addressing_style": "virtual"}),
)

IMAGE_PREFIX    = "images"
VIDEO_PREFIX    = "videos"
DOCUMENT_PREFIX = "documents"
UPLOAD_EXPIRES       = 900    # 15 minutes — presigned PUT (images/docs)
VIDEO_UPLOAD_EXPIRES = 1800   # 30 minutes — presigned PUT (large video files)
DOWNLOAD_EXPIRES     = 3600   # 1 hour — presigned GET for documents


def image_key(property_id: str, filename: str) -> str:
    return f"{IMAGE_PREFIX}/{property_id}/{filename}"


def video_key(property_id: str, filename: str) -> str:
    return f"{VIDEO_PREFIX}/{property_id}/{filename}"


def document_key(property_id: str, filename: str) -> str:
    return f"{DOCUMENT_PREFIX}/{property_id}/{filename}"


def image_cdn_url(object_key: str) -> str:
    """Return the CloudFront URL for an image or video (long-cached, public)."""
    return f"https://{MEDIA_CDN}/{object_key}"


def video_cdn_url(object_key: str) -> str:
    """Return the CloudFront URL for a video."""
    return f"https://{MEDIA_CDN}/{object_key}"


def presigned_put(object_key: str, content_type: str, expires: int = UPLOAD_EXPIRES) -> str:
    """Generate a presigned PUT URL for direct browser → S3 upload."""
    return _s3.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": MEDIA_BUCKET,
            "Key": object_key,
            "ContentType": content_type,
        },
        ExpiresIn=expires,
    )


def presigned_get(object_key: str, expires: int = DOWNLOAD_EXPIRES, download_filename: str | None = None) -> str:
    """Generate a presigned GET URL for document download (time-limited).

    If download_filename is provided, S3 returns a Content-Disposition: attachment
    header so the browser saves the file with that name instead of rendering it
    inline (matters for PDFs, which Chrome/Firefox preview by default).
    """
    params: dict = {
        "Bucket": MEDIA_BUCKET,
        "Key": object_key,
    }
    if download_filename:
        # RFC 5987 filename* handles unicode/spaces/quotes safely
        params["ResponseContentDisposition"] = f"attachment; filename*=UTF-8''{quote(download_filename)}"
    return _s3.generate_presigned_url(
        "get_object",
        Params=params,
        ExpiresIn=expires,
    )


def delete_object(object_key: str) -> None:
    _s3.delete_object(Bucket=MEDIA_BUCKET, Key=object_key)


def list_objects(prefix: str) -> list[str]:
    """Return all S3 object keys under the given prefix."""
    paginator = _s3.get_paginator("list_objects_v2")
    keys = []
    for page in paginator.paginate(Bucket=MEDIA_BUCKET, Prefix=prefix):
        for obj in page.get("Contents", []):
            keys.append(obj["Key"])
    return keys
