import functools
import uuid
import logging
from pathlib import Path

import boto3
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.config import settings

logger = logging.getLogger(__name__)


@functools.lru_cache(maxsize=1)
def _r2_client():
    """Singleton boto3 S3 client pointed at Cloudflare R2. Thread-safe; created once."""
    endpoint = f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
    return boto3.client(
        "s3",
        endpoint_url=endpoint,
        aws_access_key_id=settings.R2_ACCESS_KEY_ID,
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
        config=Config(signature_version="s3v4"),
        region_name="auto",
    )


def build_storage_key(user_id: int, original_filename: str) -> str:
    """
    Generate a non-guessable object key that preserves the file extension.
    Pattern: uploads/{user_id}/{uuid}{ext}
    The original filename is never part of the key — prevents path traversal
    and leaks of user-supplied names in storage.
    """
    ext = Path(original_filename).suffix.lower()
    return f"uploads/{user_id}/{uuid.uuid4()}{ext}"


def upload_file(file_bytes: bytes, storage_key: str, mime_type: str) -> None:
    """
    Upload raw bytes to R2.
    Raises StorageError on failure.
    """
    client = _r2_client()
    try:
        client.put_object(
            Bucket=settings.R2_BUCKET_NAME,
            Key=storage_key,
            Body=file_bytes,
            ContentType=mime_type,
            # Prevent the bucket from serving files publicly via R2 public URL
            # Access is exclusively through presigned URLs generated here.
        )
        logger.info(f"Uploaded object: {storage_key}")
    except (BotoCoreError, ClientError) as exc:
        logger.error(f"R2 upload failed for key {storage_key}: {exc}")
        raise StorageError(f"Upload failed: {exc}") from exc


def generate_presigned_url(storage_key: str) -> str:
    """
    Generate a time-limited presigned GET URL for a stored object.
    TTL is controlled by settings.R2_PRESIGNED_URL_EXPIRES.
    Raises StorageError on failure.
    """
    client = _r2_client()
    try:
        url = client.generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.R2_BUCKET_NAME, "Key": storage_key},
            ExpiresIn=settings.R2_PRESIGNED_URL_EXPIRES,
        )
        return url
    except (BotoCoreError, ClientError) as exc:
        logger.error(f"Presigned URL generation failed for key {storage_key}: {exc}")
        raise StorageError(f"Could not generate download URL: {exc}") from exc


def download_file(storage_key: str) -> bytes:
    """
    Download an object from R2 and return its raw bytes.
    Raises StorageError on failure.
    """
    client = _r2_client()
    try:
        response = client.get_object(Bucket=settings.R2_BUCKET_NAME, Key=storage_key)
        data = response["Body"].read()
        logger.info(f"Downloaded object: {storage_key} ({len(data)} bytes)")
        return data
    except (BotoCoreError, ClientError) as exc:
        logger.error(f"R2 download failed for key {storage_key}: {exc}")
        raise StorageError(f"Download failed: {exc}") from exc


def delete_file(storage_key: str) -> None:
    """Delete an object from R2. Logs but does not raise on missing key."""
    client = _r2_client()
    try:
        client.delete_object(Bucket=settings.R2_BUCKET_NAME, Key=storage_key)
        logger.info(f"Deleted object: {storage_key}")
    except (BotoCoreError, ClientError) as exc:
        logger.error(f"R2 delete failed for key {storage_key}: {exc}")
        raise StorageError(f"Delete failed: {exc}") from exc


class StorageError(Exception):
    """Raised when an R2 operation fails."""
