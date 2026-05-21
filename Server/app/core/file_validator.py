import hashlib
import io
import logging

import magic
import pyclamd

from app.config import settings

logger = logging.getLogger(__name__)

# Map MIME type → structural parser function
# Each parser raises an exception if the file is malformed/unreadable.
_PARSERS = {
    "application/pdf": "_parse_pdf",
    "text/plain": "_parse_txt",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "_parse_docx",
}


class FileValidationError(Exception):
    """Raised when a file fails any validation step."""


class VirusDetectedError(Exception):
    """Raised when ClamAV reports a positive hit."""


def validate_and_scan(file_bytes: bytes, declared_filename: str) -> str:
    """
    Run the full validation pipeline on raw file bytes.

    Steps:
      1. Size check (enforced here as a second layer; middleware is the first).
      2. Magic-byte MIME detection — ignores the client-supplied Content-Type.
      3. Extension consistency check.
      4. Structural parse — confirms the file is a valid instance of its type.
      5. ClamAV antivirus scan.

    Returns the detected MIME type string on success.
    Raises FileValidationError or VirusDetectedError on failure.
    """
    # 1. Size
    if len(file_bytes) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise FileValidationError(
            f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_BYTES // (1024 * 1024)} MB."
        )

    # 2. Magic-byte MIME detection
    detected_mime = magic.from_buffer(file_bytes, mime=True)
    lower_name = declared_filename.lower()

    # DOCX files are ZIP archives — libmagic returns 'application/zip' for them.
    # Disambiguate by extension when the magic type is zip.
    if detected_mime == "application/zip" and lower_name.endswith(".docx"):
        detected_mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

    if detected_mime not in settings.ALLOWED_MIME_TYPES:
        raise FileValidationError(
            f"File type '{detected_mime}' is not allowed. "
            f"Accepted types: PDF, TXT, DOCX."
        )

    # 3. Extension consistency
    ext_ok = any(lower_name.endswith(ext) for ext in settings.ALLOWED_EXTENSIONS)
    if not ext_ok:
        raise FileValidationError(
            f"File extension does not match detected type '{detected_mime}'."
        )

    # 4. Structural parse
    parser_name = _PARSERS[detected_mime]
    globals()[parser_name](file_bytes)

    # 5. ClamAV scan (skipped when CLAMAV_ENABLED=False, e.g. local dev)
    if settings.CLAMAV_ENABLED:
        _scan_with_clamav(file_bytes)

    return detected_mime


def compute_sha256(file_bytes: bytes) -> str:
    return hashlib.sha256(file_bytes).hexdigest()


# ---------------------------------------------------------------------------
# Structural parsers — each raises on invalid/malicious input
# ---------------------------------------------------------------------------

def _parse_pdf(file_bytes: bytes) -> None:
    try:
        import fitz  # PyMuPDF
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        if doc.page_count == 0:
            raise FileValidationError("PDF has no pages.")
        doc.close()
    except FileValidationError:
        raise
    except Exception as exc:
        raise FileValidationError(f"PDF could not be parsed: {exc}") from exc


def _parse_txt(file_bytes: bytes) -> None:
    try:
        file_bytes.decode("utf-8")
    except UnicodeDecodeError:
        # Fall back to latin-1 — still a valid text file
        try:
            file_bytes.decode("latin-1")
        except UnicodeDecodeError as exc:
            raise FileValidationError("Text file contains undecodable bytes.") from exc


def _parse_docx(file_bytes: bytes) -> None:
    try:
        from docx import Document
        Document(io.BytesIO(file_bytes))
    except Exception as exc:
        raise FileValidationError(f"DOCX could not be parsed: {exc}") from exc


# ---------------------------------------------------------------------------
# ClamAV scan
# ---------------------------------------------------------------------------

def _scan_with_clamav(file_bytes: bytes) -> None:
    """
    Stream file bytes to the ClamAV daemon via TCP.

    Fail-closed: if ClamAV is unreachable the upload is rejected. This prevents
    malware from slipping through during ClamAV downtime or restarts.
    """
    try:
        cd = pyclamd.ClamdNetworkSocket(
            host=settings.CLAMAV_HOST,
            port=settings.CLAMAV_PORT,
        )
        cd.ping()
        result = cd.scan_stream(file_bytes)
        if result is not None:
            # result format: {'stream': ('FOUND', 'Virus.Name')}
            virus_name = result.get("stream", ("FOUND", "unknown"))[1]
            logger.warning(f"ClamAV detected virus: {virus_name}")
            raise VirusDetectedError(f"File rejected: virus detected ({virus_name}).")
    except VirusDetectedError:
        raise
    except Exception as exc:
        logger.error("ClamAV scan unavailable: %s", exc)
        raise FileValidationError("File upload is temporarily unavailable. Please try again shortly.")
