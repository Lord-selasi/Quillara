"""
Document summarization using Claude Haiku.

Takes the first SUMMARY_MAX_CHARS of extracted+cleaned text and requests
a concise 3–5 sentence summary. The result is stored in DocumentSummary
as a cache — subsequent requests read from the DB, not the LLM.
"""
import logging

import anthropic

from app.config import settings

logger = logging.getLogger(__name__)

_client: anthropic.AsyncAnthropic | None = None

_SYSTEM_PROMPT = (
    "You are a study assistant. Given document content, write a concise "
    "3-5 sentence summary covering the document's main topic, key concepts, "
    "and scope. Be factual and direct. Do not add commentary or opinions."
)


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(
            api_key=settings.ANTHROPIC_API_KEY,
            timeout=30.0,
        )
    return _client


async def summarize(text: str, filename: str) -> str:
    """
    Generate a summary for the given document text.

    Args:
        text:     Cleaned, extracted document text (will be truncated internally).
        filename: Original filename, used as context in the prompt.

    Returns:
        Summary string from the LLM.

    Raises:
        anthropic.APIError: On API failure (caller should handle and mark doc failed).
    """
    excerpt = text[: settings.SUMMARY_MAX_CHARS]

    message = await _get_client().messages.create(
        model=settings.SUMMARY_MODEL,
        max_tokens=512,
        system=_SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": (
                    f"Document filename: {filename}\n\n"
                    f"Content:\n{excerpt}"
                ),
            }
        ],
    )
    return message.content[0].text.strip()
