"""
Hybrid section splitter for thesis documents.

Detection order (Option C):
  1. DOCX: paragraph style == "Heading 1"
  2. PDF: font-size heuristic (spans ≥1.3× body size, short, likely bold)
  3. Regex: common thesis/chapter heading patterns on extracted plain text
  4. Fallback: treat the whole document as a single "Document" section

All strategies return a list of Section objects with a title and raw content.
Sections with no content after stripping are discarded at each stage.
"""
import io
import logging
import re
from collections import Counter
from dataclasses import dataclass, field

import fitz  # PyMuPDF
from docx import Document as DocxDocument

logger = logging.getLogger(__name__)

_MIME_PDF = "application/pdf"
_MIME_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

# Regex matching common thesis section headings (applied line-by-line on extracted text).
#
# Pattern: keyword at start of line, optionally followed by a separator (colon, dash, period)
# and arbitrary title text.  This handles both:
#   - Bare headings:   "Abstract", "Introduction"
#   - Titled headings: "Chapter 1: Introduction", "Chapter 2: Problem Statement and Motivation"
#
# The trailing group (?:[:\s,.-].*|\s*)$ means: either a separator + rest of title, or
# just trailing whitespace — so the keyword can appear alone OR precede a subtitle.
_HEADING_RE = re.compile(
    r"^(?:"
    # ── Thesis / book structure ───────────────────────────────────────────
    r"chapter\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|[ivxlcdmIVXLCDM]+)\b"
    # ── Numbered headings: Arabic top-level only ("1. Title", "1 Title") ──
    r"|\d+\.?\s+(?-i:[A-Z])\w*"
    # ── Roman numeral headings (IEEE): "I. Introduction", "II. Methods" ──
    r"|(?:I{1,3}|IV|VI{0,3}|IX|XI{0,3}|XIV|XV|XVI{0,3}|XIX|XX)\.?\s+(?-i:[A-Z])\w*"
    # ── Universal academic keywords ───────────────────────────────────────
    r"|abstract"
    r"|introduction"
    r"|conclusion(?:s)?"
    r"|references"
    r"|bibliography"
    r"|(?:research\s+)?methodology"
    r"|(?:materials\s+and\s+)?methods?"
    r"|(?:literature|related\s+work)\s+review"
    r"|related\s+work"
    r"|discussion(?:s)?"
    r"|results?"
    r"|findings"
    r"|background(?:\s+research)?"
    r"|theoretical\s+framework"
    r"|acknowledgements?"
    r"|appendix(?:\s+[a-z])?"
    # ── Journal / conference specific ────────────────────────────────────
    r"|experiments?"
    r"|experimental\s+(?:setup|design|evaluation|results?)"
    r"|evaluation"
    r"|implementation"
    r"|system\s+(?:design|model|overview|architecture|description)"
    r"|proposed\s+(?:method|approach|system|framework|model|algorithm)"
    r"|(?:data\s+)?analysis"
    r"|dataset"
    r"|limitations?"
    r"|future\s+work"
    r"|summary"
    r"|overview"
    r")(?:[:\s,.-].*|\s*)$",
    re.IGNORECASE,
)

# Figure/table caption prefixes — used to reject false-positive ALL-CAPS headings
_CAPTION_RE = re.compile(r"^(?:fig(?:ure)?|table|eq(?:uation)?|listing)\b", re.IGNORECASE)

# Boilerplate section titles that carry no academic content worth summarising.
# These are valid headings in theses but consist entirely of enumerated items
# (figures, tables, abbreviations) that add noise to the section list.
_BOILERPLATE_TITLE_RE = re.compile(
    r"^(?:"
    r"list\s+of\s+(?:tables?|figures?|illustrations?|abbreviations?|acronyms?|symbols?|plates?)"
    r"|table\s+of\s+contents?"
    r"|contents?"
    r"|dedication"
    r"|copyright(?:\s+page?)?"
    r")(?:[:\s,.-].*|\s*)$",
    re.IGNORECASE,
)


@dataclass
class Section:
    title: str
    content: str
    lines: list[str] = field(default_factory=list, repr=False)


# Public entry point

def split_sections(raw: bytes, mime_type: str) -> list[Section]:
    """
    Split raw document bytes into labelled sections.

    Returns at least one Section (the whole-document fallback) if any text
    can be extracted, or an empty list for image-only / unreadable documents.
    """
    sections: list[Section] = []

    if mime_type == _MIME_DOCX:
        sections = _split_docx(raw)
    elif mime_type == _MIME_PDF:
        sections = _strip_front_matter(_split_pdf_by_fontsize(raw))

    sections = _drop_empty(sections)
    sections = _drop_boilerplate(sections)

    # If the font-size/DOCX strategy produced only a single untitled blob it means
    # no headings were detected — discard and let the regex strategy try instead.
    if len(sections) == 1 and not sections[0].title.strip():
        sections = []

    if not sections:
        plain = _extract_plain(raw, mime_type)
        if plain.strip():
            sections = _split_by_regex(plain)

    sections = _drop_empty(sections)

    if not sections:
        plain = _extract_plain(raw, mime_type)
        if plain.strip():
            sections = [Section(title="Document", content=plain)]

    return sections


# ---------------------------------------------------------------------------
# Strategy 1: DOCX Heading 1
# ---------------------------------------------------------------------------

def _split_docx(raw: bytes) -> list[Section]:
    doc = DocxDocument(io.BytesIO(raw))
    sections: list[Section] = []
    current_title = ""
    current_paragraphs: list[str] = []

    for para in doc.paragraphs:
        style_name = para.style.name if para.style else ""
        if style_name == "Heading 1" and para.text.strip():
            if current_paragraphs:
                sections.append(Section(title=current_title, content="\n".join(current_paragraphs)))
            current_title = para.text.strip()
            current_paragraphs = []
        elif para.text.strip():
            current_paragraphs.append(para.text)

    if current_paragraphs:
        sections.append(Section(title=current_title, content="\n".join(current_paragraphs)))

    logger.debug(f"DOCX splitter found {len(sections)} sections")
    return sections


# ---------------------------------------------------------------------------
# Strategy 2: PDF font-size heuristic
# ---------------------------------------------------------------------------

def _split_pdf_by_fontsize(raw: bytes) -> list[Section]:
    sections: list[Section] = []

    with fitz.open(stream=raw, filetype="pdf") as doc:
        # Collect all font sizes to determine the body size.
        # Also track bold flag (PyMuPDF span flags bit 4 = bold) per line so
        # we can detect headings that share the same font size as body text.
        size_counts: Counter = Counter()
        all_lines: list[tuple[float, bool, str]] = []  # (avg_font_size, is_bold, line_text)

        for page in doc:
            blocks = page.get_text("dict")["blocks"]  # type: ignore[call-arg]
            for block in blocks:
                for line in block.get("lines", []):
                    spans = line.get("spans", [])
                    text = " ".join(s["text"] for s in spans).strip()
                    if not text:
                        continue
                    active = [s for s in spans if s["text"].strip()]
                    if not active:
                        continue
                    sizes = [round(s["size"], 1) for s in active]
                    avg = sum(sizes) / len(sizes)
                    # A line is "bold" when the majority of its character-bearing
                    # spans carry the bold flag (bit 4 of the flags field).
                    bold_count = sum(1 for s in active if s.get("flags", 0) & 16)
                    is_bold = bold_count > len(active) / 2
                    for s in sizes:
                        size_counts[round(s)] += 1
                    all_lines.append((avg, is_bold, text))

    if not size_counts:
        return []

    body_size = size_counts.most_common(1)[0][0]
    heading_threshold = body_size * 1.3

    # Some typesetters (e.g. ACM two-column) place the section number ("3.1")
    # and its title ("KDE Review in 1D Space") on separate consecutive bold lines.
    # Merge them so the heading regex can match the combined string.
    _SEC_NUM_RE = re.compile(r"^\d+\.?(?:\d+\.?)*$")
    merged: list[tuple[float, bool, str]] = []
    i = 0
    while i < len(all_lines):
        avg, is_bold, text = all_lines[i]
        if (is_bold and _SEC_NUM_RE.match(text)
                and i + 1 < len(all_lines) and all_lines[i + 1][1]):
            next_avg, _, next_text = all_lines[i + 1]
            merged.append((max(avg, next_avg), True, f"{text} {next_text}"))
            i += 2
            continue
        merged.append((avg, is_bold, text))
        i += 1
    all_lines = merged

    current_title = ""
    current_lines: list[str] = []

    for avg_size, is_bold, text in all_lines:
        # Primary signal: larger font size (catches headings with explicit sizing).
        # Keyword check prevents paper titles, author lines, and captions from
        # being mistaken for section boundaries.
        size_heading = (
            avg_size >= heading_threshold
            and len(text) < 120
            and bool(_HEADING_RE.match(text))
        )
        # Secondary signal: bold + not-a-footnote + short + matches keyword list.
        # Footnotes/superscripts are smaller than body (e.g. 8pt vs 12pt body),
        # so 0.9× filters them while still catching headings at exactly body size.
        bold_heading = (
            is_bold
            and avg_size >= body_size * 0.9
            and len(text) < 100
            and bool(_HEADING_RE.match(text))
        )
        # Tertiary signal: ALL-CAPS bold short line that isn't a figure/table caption.
        # Catches journal headings (IEEE style) where the heading font is the same
        # size as body text but written in all-caps bold, e.g. "INTRODUCTION",
        # "RELATED WORK", "EXPERIMENTAL RESULTS".
        allcaps_heading = (
            is_bold
            and avg_size >= body_size * 0.9
            and len(text) < 80
            and text == text.upper()
            and len(text.split()) >= 1
            and not _CAPTION_RE.match(text)
        )
        if size_heading or bold_heading or allcaps_heading:
            if current_lines:
                sections.append(Section(title=current_title, content="\n".join(current_lines)))
            current_title = text
            current_lines = []
        else:
            current_lines.append(text)

    if current_lines:
        sections.append(Section(title=current_title, content="\n".join(current_lines)))

    logger.debug(f"PDF font-size splitter found {len(sections)} sections (body_size={body_size}pt)")
    return sections


# ---------------------------------------------------------------------------
# Strategy 3: Regex on plain text
# ---------------------------------------------------------------------------

def _split_by_regex(text: str) -> list[Section]:
    sections: list[Section] = []
    current_title = ""
    current_lines: list[str] = []

    for line in text.splitlines():
        stripped = line.strip()
        if stripped and _HEADING_RE.match(stripped):
            if current_lines:
                sections.append(Section(title=current_title, content="\n".join(current_lines)))
            current_title = stripped
            current_lines = []
        elif stripped:
            current_lines.append(stripped)

    if current_lines:
        sections.append(Section(title=current_title, content="\n".join(current_lines)))

    logger.debug(f"Regex splitter found {len(sections)} sections")
    return sections


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _strip_front_matter(sections: list[Section]) -> list[Section]:
    """Drop leading sections whose titles don't match a known heading pattern.

    Covers PDF cover pages, repository metadata, and title-page fragments that
    the font-size heuristic picks up before the first real chapter heading.
    """
    for i, section in enumerate(sections):
        if section.title.strip() and _HEADING_RE.match(section.title.strip()):
            return sections[i:]
    return sections


def _drop_empty(sections: list[Section]) -> list[Section]:
    return [s for s in sections if s.content.strip()]


def _drop_boilerplate(sections: list[Section]) -> list[Section]:
    return [s for s in sections if not _BOILERPLATE_TITLE_RE.match(s.title.strip())]


def _extract_plain(raw: bytes, mime_type: str) -> str:
    """Lightweight plain-text extraction used only for fallback strategies."""
    try:
        if mime_type == _MIME_PDF:
            parts: list[str] = []
            with fitz.open(stream=raw, filetype="pdf") as doc:
                for page in doc:
                    t = page.get_text("text")
                    if t.strip():
                        parts.append(t)
            return "\n".join(parts)
        elif mime_type == _MIME_DOCX:
            doc = DocxDocument(io.BytesIO(raw))
            return "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        else:
            try:
                return raw.decode("utf-8")
            except UnicodeDecodeError:
                return raw.decode("latin-1")
    except Exception as exc:
        logger.warning(f"Plain text extraction failed in splitter: {exc}")
        return ""
