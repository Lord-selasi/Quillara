"""
Section summarization using Claude Haiku.

Sends up to SUMMARY_MAX_CHARS of cleaned section text to Claude and returns
a detailed, section-aware academic summary. Results are cached in the DB —
subsequent reads come from the DB, not the LLM.
"""
from __future__ import annotations

import logging

import anthropic

from app.config import settings

logger = logging.getLogger(__name__)

_client: anthropic.AsyncAnthropic | None = None

_SYSTEM_PROMPT = (
    "You are an academic study assistant. You summarize individual sections of "
    "research papers and theses. Given a section title and its full content, produce "
    "a detailed and accurate summary that captures:\n"
    "- The section's main purpose or argument\n"
    "- Key findings, methods, concepts, or data introduced\n"
    "- Specific results, statistics, or conclusions if present\n"
    "- How this section contributes to the overall paper\n\n"
    "Write 5-8 sentences. Use the paper's own terminology. Be specific and precise — "
    "a student reading only your summary should understand exactly what this section "
    "contains. Do not add commentary, opinions, or information not in the content."
)


def _get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(
            api_key=settings.ANTHROPIC_API_KEY,
            timeout=60.0,
        )
    return _client


async def summarize(text: str, section_title: str) -> str:
    """
    Generate a detailed summary for a named section of an academic document.

    Args:
        text:          Cleaned section text (truncated internally to SUMMARY_MAX_CHARS).
        section_title: Section heading used to frame the summary request.

    Returns:
        Summary string from the LLM.

    Raises:
        anthropic.APIError: On API failure (caller handles and stores summary=None).
    """
    excerpt = text[: settings.SUMMARY_MAX_CHARS]

    message = await _get_client().messages.create(
        model=settings.SUMMARY_MODEL,
        max_tokens=1024,
        system=_SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": (
                    f"Section: {section_title}\n\n"
                    f"Content:\n{excerpt}"
                ),
            }
        ],
    )
    return message.content[0].text.strip()
