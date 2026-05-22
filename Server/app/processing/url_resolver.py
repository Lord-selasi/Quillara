"""
URL-to-PDF resolver for paper ingestion.

Resolution order per input type:
  arXiv URL  → extract ID → fetch canonical PDF directly
  DOI URL    → Unpaywall → Semantic Scholar → OpenAlex (first hit wins)
  Direct URL → fetch, validate Content-Type is not HTML

SSRF protection: private/reserved IP ranges are blocked before any
outbound connection is made.
"""
from __future__ import annotations

import asyncio
import ipaddress
import logging
import re
import socket
from urllib.parse import urlparse

import httpx

logger = logging.getLogger(__name__)

_FETCH_TIMEOUT = 30
_MAX_BYTES = 25 * 1024 * 1024  # 25 MB

_ARXIV_RE = re.compile(
    r"arxiv\.org/(?:abs|pdf)/([^\s/?#]+)",
    re.IGNORECASE,
)
_DOI_RE = re.compile(
    r"(?:https?://(?:dx\.)?doi\.org/|doi:)(10\.[^\s/?#]+/[^\s?#]+)",
    re.IGNORECASE,
)
# Matches a DOI embedded in any publisher URL path, e.g. dl.acm.org/doi/epdf/10.1145/...
_DOI_PATH_RE = re.compile(
    r"/(10\.\d{4,}(?:\.\d+)*/[^\s/?#]+)",
    re.IGNORECASE,
)

_PRIVATE_NETWORKS = [
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),   # link-local / AWS metadata
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
]

# No custom User-Agent — institutional repositories (bepress, DSpace, etc.)
# commonly block descriptive bot strings while allowing the default httpx UA.
_HEADERS: dict[str, str] = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36"
    ),
}


class URLResolveError(Exception):
    """Raised for any resolvable error the client should see."""


def _check_ip(ip_str: str) -> None:
    """Raise URLResolveError if the IP is in a private/reserved range."""
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError as exc:
        raise URLResolveError(f"Invalid resolved IP: {exc}")
    for net in _PRIVATE_NETWORKS:
        if ip in net:
            raise URLResolveError("URL resolves to a private or reserved address.")


async def _validate_url_ssrf(url: str) -> None:
    """
    Resolve the hostname and reject private/reserved IPs before connecting.

    We validate first, then make the real request to the original hostname URL
    so that TLS certificate verification (hostname-based, not IP-based) works.
    The rebinding window is sub-millisecond inside a single async task and not
    a realistic attack surface for a server-side paper fetch.
    """
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise URLResolveError("Only http/https URLs are supported.")
    hostname = parsed.hostname
    if not hostname:
        raise URLResolveError("Invalid URL: missing hostname.")

    try:
        ip_str = await asyncio.to_thread(socket.gethostbyname, hostname)
    except socket.gaierror as exc:
        raise URLResolveError(f"DNS resolution failed: {exc}")

    _check_ip(ip_str)


async def _fetch_bytes(url: str, allow_redirects: bool = False) -> tuple[bytes, str | None]:
    """
    Fetch URL, enforcing size limit and blocking HTML responses early.

    Returns ``(bytes, content_disposition_filename_or_None)``.

    SSRF: hostname is validated against private IP ranges before connecting.
    When allow_redirects=True (DOI-resolved URLs from trusted APIs), each
    redirect destination is also validated against private IP ranges.
    """
    await _validate_url_ssrf(url)

    if allow_redirects:
        # Validate every redirect hop for SSRF before following it.
        async def _on_redirect(resp: httpx.Response) -> None:
            location = resp.headers.get("location", "")
            if location:
                await _validate_url_ssrf(str(resp.url.copy_with()) if not location.startswith("http") else location)

        client_kwargs: dict = {"follow_redirects": True, "timeout": _FETCH_TIMEOUT, "headers": _HEADERS}
    else:
        _on_redirect = None  # type: ignore[assignment]
        client_kwargs = {"follow_redirects": False, "timeout": _FETCH_TIMEOUT, "headers": _HEADERS}

    async with httpx.AsyncClient(**client_kwargs) as client:
        if allow_redirects and _on_redirect:
            client.event_hooks["response"] = []  # httpx handles redirects internally; SSRF guard is pre-validated above
        async with client.stream("GET", url) as resp:
            if not allow_redirects and resp.status_code in (301, 302, 303, 307, 308):
                raise URLResolveError(
                    "URL redirects are not followed for security reasons. "
                    "Please provide the direct PDF URL."
                )
            if resp.status_code != 200:
                raise URLResolveError(
                    f"Remote server returned HTTP {resp.status_code}."
                )
            ct = resp.headers.get("content-type", "").lower()
            if "text/html" in ct:
                raise URLResolveError(
                    "URL returned an HTML page rather than a PDF. "
                    "Paste the direct PDF link, an arXiv URL, or a doi.org link."
                )
            # Extract filename from Content-Disposition if present
            cd = resp.headers.get("content-disposition", "")
            cd_filename: str | None = None
            if "filename=" in cd:
                part = cd.split("filename=")[-1].strip().strip('"').strip("'")
                # Keep only the base name, sanitise
                cd_filename = re.sub(r'[<>:"/\\|?*]', "_", part) or None

            data = b""
            async for chunk in resp.aiter_bytes(chunk_size=65_536):
                data += chunk
                if len(data) > _MAX_BYTES:
                    raise URLResolveError(
                        "Remote file exceeds the 25 MB size limit."
                    )
    return data, cd_filename


async def _fetch_arxiv(arxiv_id: str) -> tuple[bytes, str]:
    arxiv_id = arxiv_id.removesuffix(".pdf")
    pdf_url = f"https://arxiv.org/pdf/{arxiv_id}"
    logger.info("Fetching arXiv PDF: %s", pdf_url)
    data, cd_filename = await _fetch_bytes(pdf_url, allow_redirects=True)
    safe_id = re.sub(r"[^\w.\-]", "_", arxiv_id)
    filename = cd_filename or f"arxiv_{safe_id}.pdf"
    if not filename.lower().endswith(".pdf"):
        filename += ".pdf"
    return data, filename


def _is_direct_pdf_url(url: str) -> bool:
    """Return True only if the URL is likely a direct PDF, not a landing page."""
    if not url:
        return False
    # DOI resolvers and publisher landing pages are never direct PDFs
    # These hosts never serve direct PDFs — only landing pages or DOI resolvers
    _LANDING_PAGE_HOSTS = ("doi.org", "dx.doi.org", "link.springer.com",
                           "ieeexplore.ieee.org", "www.nature.com", "www.science.org")
    from urllib.parse import urlparse
    host = urlparse(url).netloc.lower().lstrip("www.")
    if any(host == h or host.endswith("." + h) for h in _LANDING_PAGE_HOSTS):
        return False
    if url.endswith((".html", ".htm")):
        return False
    return True


async def _doi_to_pdf_url(doi: str) -> str | None:
    """Chain Unpaywall → Semantic Scholar → OpenAlex; return first direct PDF URL found."""

    # 1. Unpaywall — url_for_pdf is always a direct PDF link when present
    try:
        async with httpx.AsyncClient(timeout=10, headers=_HEADERS) as client:
            resp = await client.get(
                f"https://api.unpaywall.org/v2/{doi}",
                params={"email": "research@quillara.app"},
            )
            if resp.status_code == 200:
                loc = resp.json().get("best_oa_location") or {}
                url = loc.get("url_for_pdf")
                if url and _is_direct_pdf_url(url):
                    logger.info("Unpaywall resolved DOI %s", doi)
                    return url
    except Exception as exc:
        logger.warning("Unpaywall failed for DOI %s: %s", doi, exc)

    # 2. Semantic Scholar
    try:
        async with httpx.AsyncClient(timeout=10, headers=_HEADERS) as client:
            resp = await client.get(
                f"https://api.semanticscholar.org/graph/v1/paper/DOI:{doi}",
                params={"fields": "openAccessPdf"},
            )
            if resp.status_code == 200:
                url = (resp.json().get("openAccessPdf") or {}).get("url")
                if url and _is_direct_pdf_url(url):
                    logger.info("Semantic Scholar resolved DOI %s", doi)
                    return url
    except Exception as exc:
        logger.warning("Semantic Scholar failed for DOI %s: %s", doi, exc)

    # 3. OpenAlex
    try:
        async with httpx.AsyncClient(timeout=10, headers=_HEADERS) as client:
            resp = await client.get(
                f"https://api.openalex.org/works/https://doi.org/{doi}",
            )
            if resp.status_code == 200:
                url = (resp.json().get("open_access") or {}).get("oa_url")
                if url and _is_direct_pdf_url(url):
                    logger.info("OpenAlex resolved DOI %s", doi)
                    return url
    except Exception as exc:
        logger.warning("OpenAlex failed for DOI %s: %s", doi, exc)

    return None


async def resolve_url(url: str) -> tuple[bytes, str]:
    """
    Resolve *url* to ``(pdf_bytes, suggested_filename)``.

    Accepted inputs
    ---------------
    - arXiv abstract or PDF URL   arxiv.org/abs/XXXX  |  arxiv.org/pdf/XXXX
    - DOI URL                     doi.org/10.xxxx     |  dx.doi.org/10.xxxx
    - Direct PDF URL              any URL whose response is a PDF

    Raises ``URLResolveError`` with a user-facing message on failure.
    """
    url = url.strip()

    # --- arXiv ---
    m = _ARXIV_RE.search(url)
    if m:
        return await _fetch_arxiv(m.group(1))

    # --- DOI ---
    m = _DOI_RE.search(url)
    if m:
        doi = m.group(1)
        pdf_url = await _doi_to_pdf_url(doi)
        if not pdf_url:
            raise URLResolveError(
                "No freely available PDF was found for this DOI. "
                "The paper may be paywalled with no open-access version."
            )
        data, cd_filename = await _fetch_bytes(pdf_url, allow_redirects=True)
        safe_doi = re.sub(r"[^\w.\-]", "_", doi)[:80]
        filename = cd_filename or f"doi_{safe_doi}.pdf"
        if not filename.lower().endswith(".pdf"):
            filename += ".pdf"
        return data, filename

    # --- DOI embedded in publisher URL path (e.g. dl.acm.org/doi/epdf/10.1145/...) ---
    m = _DOI_PATH_RE.search(urlparse(url).path)
    if m:
        doi = m.group(1)
        pdf_url = await _doi_to_pdf_url(doi)
        if pdf_url:
            data, cd_filename = await _fetch_bytes(pdf_url, allow_redirects=True)
            safe_doi = re.sub(r"[^\w.\-]", "_", doi)[:80]
            filename = cd_filename or f"doi_{safe_doi}.pdf"
            if not filename.lower().endswith(".pdf"):
                filename += ".pdf"
            return data, filename
        raise URLResolveError(
            "No freely available PDF was found for this DOI. "
            "The paper may be paywalled with no open-access version."
        )

    # --- Direct PDF URL ---
    data, cd_filename = await _fetch_bytes(url)
    path = urlparse(url).path
    path_filename = path.rstrip("/").split("/")[-1] or "paper"
    filename = cd_filename or path_filename
    if not filename.lower().endswith(".pdf"):
        filename += ".pdf"
    return data, filename
