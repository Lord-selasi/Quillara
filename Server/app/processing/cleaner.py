"""
Rule-based text cleaning applied after extraction.

Goals:
  - Remove noise (control characters, repeated whitespace, page artefacts)
  - Normalise unicode
  - Preserve semantic structure (paragraph breaks)
"""
import re
import unicodedata


def clean_text(text: str) -> str:
    """
    Apply rule-based cleaning to extracted document text.

    Steps (order matters):
      1. Unicode NFKC normalisation — resolves ligatures, compatibility chars
      2. Strip control characters except \\t and \\n
      3. Remove common PDF extraction artefacts (page numbers, running headers)
      4. Collapse excessive blank lines (>2 consecutive)
      5. Strip leading/trailing whitespace per line
      6. Strip overall leading/trailing whitespace
    """
    text = unicodedata.normalize("NFKC", text)
    text = _strip_control_chars(text)
    text = _remove_pdf_artefacts(text)
    text = _collapse_blank_lines(text)
    text = _strip_line_whitespace(text)
    return text.strip()


def _strip_control_chars(text: str) -> str:
    # Keep printable chars, tab, and newline; remove everything else (NUL, BEL, etc.)
    return re.sub(r"[^\x09\x0A\x20-\x7E\x80-\uFFFF]", "", text)


def _remove_pdf_artefacts(text: str) -> str:
    # Standalone page numbers: a line containing only digits (optionally with surrounding space)
    text = re.sub(r"(?m)^\s*\d{1,4}\s*$", "", text)
    # Lines that look like running headers/footers: very short lines (<= 4 words) that repeat
    # We only strip lines that are purely numeric or single-word uppercase (common in PDFs)
    text = re.sub(r"(?m)^[A-Z]{2,40}\s*$", "", text)
    return text


def _collapse_blank_lines(text: str) -> str:
    # Reduce 3+ consecutive blank lines to 2
    return re.sub(r"\n{3,}", "\n\n", text)


def _strip_line_whitespace(text: str) -> str:
    lines = [line.rstrip() for line in text.splitlines()]
    return "\n".join(lines)
