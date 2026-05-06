"""
Extract bibliographic metadata from an academic document using Claude.

Sends the first METADATA_EXCERPT_CHARS characters (title page + abstract area)
to Claude and asks for structured JSON. All fields are optional — missing fields
come back as null and are stored as None.
"""
import json
import logging
import re
from typing import Optional

import anthropic

from app.config import settings

logger = logging.getLogger(__name__)

METADATA_EXCERPT_CHARS = 3000

_SYSTEM_PROMPT = (
    "You are a bibliographic metadata extractor. Given the opening text of an academic "
    "document, extract citation metadata and return ONLY a valid JSON object. "
    "No explanation, no markdown, no code fences — raw JSON only."
)

_USER_PROMPT_TEMPLATE = """\
Extract the following fields from this document excerpt. Use null for any field not found.

{
  "authors": "<Last, First and Last, First — all authors>",
  "title": "<full document title>",
  "year": "<4-digit year>",
  "institution": "<university or institution name>",
  "thesis_type": "<PhD | Master's | Bachelor's | null>",
  "doi": "<DOI string without https://doi.org prefix, or null>",
  "url": "<URL if present, or null>"
}

Document excerpt:
"""

_CODE_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL)


class CitationMetadata:
    __slots__ = ("authors", "title", "year", "institution", "thesis_type", "doi", "url")

    def __init__(
        self,
        authors: Optional[str] = None,
        title: Optional[str] = None,
        year: Optional[str] = None,
        institution: Optional[str] = None,
        thesis_type: Optional[str] = None,
        doi: Optional[str] = None,
        url: Optional[str] = None,
    ):
        self.authors = authors
        self.title = title
        self.year = year
        self.institution = institution
        self.thesis_type = thesis_type
        self.doi = doi
        self.url = url


_VALID_THESIS_TYPES = {"PhD", "Master's", "Bachelor's"}
_YEAR_RE = re.compile(r"^\d{4}$")

_client: Optional[anthropic.AsyncAnthropic] = None


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(
            api_key=settings.ANTHROPIC_API_KEY,
            timeout=30.0,
        )
    return _client


async def extract_citation_metadata(text: str) -> CitationMetadata:
    """
    Extract bibliographic metadata from document text.

    Returns a CitationMetadata with whatever fields could be found.
    Never raises — on any failure returns an empty CitationMetadata.
    """
    excerpt = text[:METADATA_EXCERPT_CHARS]
    try:
        message = await _get_client().messages.create(
            model=settings.SUMMARY_MODEL,
            max_tokens=512,
            system=_SYSTEM_PROMPT,
            messages=[{"role": "user", "content": _USER_PROMPT_TEMPLATE + excerpt}],
        )
        raw = message.content[0].text.strip() if message.content else ""
        # Strip markdown code fences Claude occasionally adds despite instructions
        fence_match = _CODE_FENCE_RE.search(raw)
        if fence_match:
            raw = fence_match.group(1).strip()
        if not raw:
            logger.warning("Citation metadata extraction returned empty response")
            return CitationMetadata()
        data = json.loads(raw)
    except Exception as exc:
        logger.warning(f"Citation metadata extraction failed: {exc}")
        return CitationMetadata()

    def _str(val) -> Optional[str]:
        return str(val).strip() or None if val and val != "null" else None

    year = _str(data.get("year"))
    if year and not _YEAR_RE.match(year):
        year = None

    thesis_type = _str(data.get("thesis_type"))
    if thesis_type not in _VALID_THESIS_TYPES:
        thesis_type = None

    return CitationMetadata(
        authors=_str(data.get("authors")),
        title=_str(data.get("title")),
        year=year,
        institution=_str(data.get("institution")),
        thesis_type=thesis_type,
        doi=_str(data.get("doi")),
        url=_str(data.get("url")),
    )
