"""
Text extraction from supported document types.

Supports: PDF (PyMuPDF), DOCX (python-docx), plain text.
Returns raw extracted text; cleaning is a separate step.
"""
import io
import logging

import fitz  # PyMuPDF
from docx import Document as DocxDocument

logger = logging.getLogger(__name__)

_MIME_PDF = "application/pdf"
_MIME_TXT = "text/plain"
_MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"


class ExtractionError(Exception):
    """Raised when text cannot be extracted from a document."""


def extract_text(raw: bytes, mime_type: str) -> str:
    """
    Extract plain text from raw document bytes.

    Args:
        raw:       Raw bytes of the uploaded file.
        mime_type: MIME type as determined by magic-byte validation.

    Returns:
        Extracted text string. May be empty for image-only PDFs.

    Raises:
        ExtractionError: If extraction fails or the mime type is unsupported.
    """
    try:
        if mime_type == _MIME_PDF:
            return _extract_pdf(raw)
        elif mime_type == _MIME_DOCX:
            return _extract_docx(raw)
        elif mime_type == _MIME_TXT:
            return _extract_txt(raw)
        else:
            raise ExtractionError(f"Unsupported MIME type: {mime_type}")
    except ExtractionError:
        raise
    except Exception as exc:
        raise ExtractionError(f"Extraction failed: {exc}") from exc


def _extract_pdf(raw: bytes) -> str:
    parts: list[str] = []
    with fitz.open(stream=raw, filetype="pdf") as doc:
        for page_num, page in enumerate(doc):
            text = page.get_text("text")
            if text.strip():
                parts.append(text)
            else:
                logger.debug(f"PDF page {page_num} yielded no text (possibly image-only)")
    return "\n".join(parts)


def _extract_docx(raw: bytes) -> str:
    doc = DocxDocument(io.BytesIO(raw))
    paragraphs = [p.text for p in doc.paragraphs if p.text.strip()]
    return "\n".join(paragraphs)


def _extract_txt(raw: bytes) -> str:
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError:
        return raw.decode("latin-1")
