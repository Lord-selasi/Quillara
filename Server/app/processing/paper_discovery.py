"""
Semantic Scholar paper discovery.

Finds papers related to an uploaded document by:
  1. Resolving the document's title/DOI to a Semantic Scholar paperId.
  2. Fetching references, citations, and recommendations in parallel.
  3. Deduplicating and sorting: open-access first, then citation count desc.

Results are cached in Redis for 30 minutes (shared across all worker replicas).
Falls back to a per-process in-memory cache when Redis is unavailable.
"""
from __future__ import annotations

import asyncio
import dataclasses
import hashlib
import json
import logging
import time
from collections import OrderedDict
from dataclasses import dataclass
from typing import Optional

import httpx

from app.config import settings

logger = logging.getLogger(__name__)

_CACHE_TTL = 1800    # 30 minutes

# In-process fallback cache (used when Redis is unavailable).
_LOCAL_CACHE: OrderedDict[str, tuple[list, float]] = OrderedDict()
_LOCAL_CACHE_MAX = 200

_S2_BASE = "https://api.semanticscholar.org/graph/v1"
_S2_REC = "https://api.semanticscholar.org/recommendations/v1"
_FIELDS = "paperId,title,authors,year,externalIds,openAccessPdf,abstract,citationCount"


@dataclass
class RelatedPaper:
    paper_id: str
    title: str
    authors: list
    year: Optional[int]
    abstract: Optional[str]
    citation_count: int
    open_access_url: Optional[str]
    doi: Optional[str]
    arxiv_id: Optional[str]
    relation: str  # 'reference' | 'citation' | 'recommendation'


def _s2_headers() -> dict:
    h: dict = {}
    if settings.SEMANTIC_SCHOLAR_API_KEY:
        h["x-api-key"] = settings.SEMANTIC_SCHOLAR_API_KEY
    return h


async def _resolve_paper_id(client: httpx.AsyncClient, title: str, doi: Optional[str]) -> Optional[str]:
    if doi:
        try:
            r = await client.get(f"{_S2_BASE}/paper/DOI:{doi}", params={"fields": "paperId"}, timeout=8.0)
            if r.status_code == 200:
                return r.json().get("paperId")
        except Exception:
            pass

    if not title:
        return None
    try:
        r = await client.get(
            f"{_S2_BASE}/paper/search",
            params={"query": title, "limit": 1, "fields": "paperId"},
            timeout=8.0,
        )
        if r.status_code == 200:
            papers = r.json().get("data", [])
            if papers:
                return papers[0].get("paperId")
    except Exception:
        pass
    return None


def _parse_entry(raw: dict, relation: str) -> Optional[RelatedPaper]:
    # References wrap in 'citedPaper'; citations in 'citingPaper'; recommendations are bare.
    paper = raw.get("citedPaper") or raw.get("citingPaper") or raw
    pid = paper.get("paperId")
    title = (paper.get("title") or "").strip()
    if not pid or not title:
        return None

    authors = [a.get("name", "") for a in paper.get("authors") or []]
    external = paper.get("externalIds") or {}
    oap = paper.get("openAccessPdf")

    return RelatedPaper(
        paper_id=pid,
        title=title,
        authors=authors,
        year=paper.get("year"),
        abstract=paper.get("abstract"),
        citation_count=paper.get("citationCount") or 0,
        open_access_url=oap.get("url") if isinstance(oap, dict) else None,
        doi=external.get("DOI"),
        arxiv_id=external.get("ArXiv"),
        relation=relation,
    )


async def _fetch_references(client: httpx.AsyncClient, paper_id: str) -> list:
    try:
        r = await client.get(
            f"{_S2_BASE}/paper/{paper_id}/references",
            params={"fields": _FIELDS, "limit": 50},
            timeout=12.0,
        )
        if r.status_code != 200:
            return []
        return [p for raw in r.json().get("data", []) if (p := _parse_entry(raw, "reference"))]
    except Exception as exc:
        logger.warning("S2 references failed: %s", exc)
        return []


async def _fetch_citations(client: httpx.AsyncClient, paper_id: str) -> list:
    try:
        r = await client.get(
            f"{_S2_BASE}/paper/{paper_id}/citations",
            params={"fields": _FIELDS, "limit": 50},
            timeout=12.0,
        )
        if r.status_code != 200:
            return []
        return [p for raw in r.json().get("data", []) if (p := _parse_entry(raw, "citation"))]
    except Exception as exc:
        logger.warning("S2 citations failed: %s", exc)
        return []


async def _fetch_recommendations(client: httpx.AsyncClient, paper_id: str) -> list:
    try:
        r = await client.get(
            f"{_S2_REC}/papers/forpaper/{paper_id}",
            params={"fields": _FIELDS, "limit": 20},
            timeout=12.0,
        )
        if r.status_code != 200:
            return []
        return [p for raw in r.json().get("recommendedPapers", []) if (p := _parse_entry(raw, "recommendation"))]
    except Exception as exc:
        logger.warning("S2 recommendations failed: %s", exc)
        return []


def _serialize(papers: list) -> str:
    return json.dumps([dataclasses.asdict(p) for p in papers])


def _deserialize(raw: str) -> list:
    return [RelatedPaper(**item) for item in json.loads(raw)]


def _local_get(cache_key: str) -> Optional[list]:
    entry = _LOCAL_CACHE.get(cache_key)
    if entry and time.time() - entry[1] < _CACHE_TTL:
        return entry[0]
    return None


def _local_set(cache_key: str, papers: list) -> None:
    _LOCAL_CACHE[cache_key] = (papers, time.time())
    _LOCAL_CACHE.move_to_end(cache_key)
    if len(_LOCAL_CACHE) > _LOCAL_CACHE_MAX:
        _LOCAL_CACHE.popitem(last=False)


async def fetch_related_papers(
    title: Optional[str],
    doi: Optional[str],
    redis=None,
) -> list:
    if not title and not doi:
        return []

    cache_key = hashlib.md5(f"{title}|{doi}".encode()).hexdigest()
    redis_key = f"s2:papers:{cache_key}"

    # L1: in-process cache (same worker, hot path).
    hit = _local_get(cache_key)
    if hit is not None:
        return hit

    # L2: Redis (shared across all worker replicas).
    if redis:
        try:
            raw = await redis.get(redis_key)
            if raw:
                papers = _deserialize(raw)
                _local_set(cache_key, papers)
                return papers
        except Exception as exc:
            logger.warning("S2 Redis cache read failed: %s", exc)

    # Cache miss — fetch from Semantic Scholar.
    async with httpx.AsyncClient(headers=_s2_headers()) as client:
        paper_id = await _resolve_paper_id(client, title or "", doi)
        if not paper_id:
            logger.info("S2: could not resolve paper for title=%r doi=%r", title, doi)
            return []

        refs, cites, recs = await asyncio.gather(
            _fetch_references(client, paper_id),
            _fetch_citations(client, paper_id),
            _fetch_recommendations(client, paper_id),
        )

    seen: set = set()
    combined: list = []
    for paper in (*refs, *cites, *recs):
        if paper.paper_id not in seen:
            seen.add(paper.paper_id)
            combined.append(paper)

    combined.sort(key=lambda p: (p.open_access_url is None, -p.citation_count))

    # Populate both cache layers.
    _local_set(cache_key, combined)
    if redis:
        try:
            await redis.setex(redis_key, _CACHE_TTL, _serialize(combined))
        except Exception as exc:
            logger.warning("S2 Redis cache write failed: %s", exc)

    logger.info("S2: found %d related papers for title=%r", len(combined), title)
    return combined
