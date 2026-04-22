# Processing Pipeline

When a document is uploaded, a background ARQ job (`process_document`) runs the full pipeline asynchronously. The API returns immediately with `status=processing`; the frontend polls every 4 seconds until `status=ready` or `status=failed`.

---

## Pipeline stages

```mermaid
flowchart TD
    Start([process_document\ndocument_id]) --> Download

    Download["1. Download from R2\ndownload_file(storage_key)"]
    Download -->|StorageError| Fail

    Split["2. Split into sections\nsplit_sections(raw, mime_type)"]
    Download --> Split
    Split -->|No sections| Fail

    Clean["3. Clean each section\nclean_text(section.content)"]
    Split --> Clean
    Clean -->|All empty| Fail

    Chunk["4. Semantic chunk full text\nsemantic_chunk(full_text)"]
    Clean --> Chunk

    Embed["5. Embed chunks\nembed([chunk.content])"]
    Chunk --> Embed

    Summarise["6. Summarise each section\nsummarise(section.content) via Claude Haiku"]
    Embed --> Summarise

    Persist["7. Persist to database\nDocumentSection rows\nDocumentChunk rows"]
    Summarise --> Persist

    Ready["8. Document.status = ready"]
    Persist --> Ready

    Fail["Document.status = failed\nfailure_reason = truncated message"]
```

---

## Stage 1 — Download from R2

The raw file bytes are fetched from Cloudflare R2 using the `storage_key` stored on the `Document` row. If the download fails (network error, missing object), the document is marked `failed` and the job exits.

---

## Stage 2 — Section splitting

`split_sections(raw: bytes, mime_type: str) -> list[Section]`

Detects chapter boundaries using a four-strategy cascade. Each strategy is tried in order; the first that produces more than one titled section wins.

### Strategy 1 — DOCX Heading 1 styles

For `.docx` files, paragraphs with `style.name == "Heading 1"` are treated as section boundaries. This is the most accurate strategy when authors use proper heading styles.

### Strategy 2 — PDF font-size heuristic

For `.pdf` files, all text spans are extracted with `PyMuPDF`. The most common font size is taken as the body size. A line is classified as a heading if:

- its average font size is ≥ 1.3× the body size (explicit sizing), **or**
- it is bold, ≥ 0.9× body size, < 100 characters, and matches the heading regex.

The 0.9× lower bound excludes footnotes and superscripts (which are smaller than body text).

### Strategy 3 — Regex on plain text

Applied when the structural strategies fail (e.g., a PDF with no font-size variation). Plain text is extracted line-by-line and matched against:

```
^(chapter \d+ | abstract | introduction | conclusion | references |
  bibliography | methodology | methods | literature review |
  discussion | results | findings | background | ...)
```

Both bare headings (`Abstract`) and titled headings (`Chapter 1: Introduction`) are matched.

### Strategy 4 — Whole-document fallback

If no headings are found after all three strategies, the entire document is returned as a single `Section(title="Document", content=full_text)`. Processing continues — the document will have one section with one summary.

### Front-matter stripping

After PDF splitting, `_strip_front_matter()` scans forward from the first section and discards all sections until it reaches one whose title matches the heading regex. This removes cover pages, repository metadata, and title-page fragments that the font-size heuristic picks up as headings before the first real chapter.

---

## Stage 3 — Text cleaning

`clean_text(text: str) -> str`

Rule-based normalisation applied per section:

- Collapse runs of whitespace and blank lines
- Remove common PDF artefacts (hyphenation at line breaks, header/footer repetition)
- Normalise Unicode punctuation

Sections that are empty after cleaning are discarded. If all sections are empty, the document is marked `failed`.

---

## Stage 4 & 5 — Semantic chunking and embedding

The cleaned text from all sections is concatenated and passed to `semantic_chunk()`.

**Semantic chunking** (LangChain-style percentile breakpoints):

1. Split text into sentences.
2. Compute cosine distance between consecutive sentence embeddings.
3. Identify breakpoints where the distance exceeds the 95th percentile (`CHUNK_BREAKPOINT_PERCENTILE`).
4. Merge sentences between breakpoints into chunks, with a hard upper bound of 300 words per chunk (`CHUNK_MAX_WORDS`).

Each chunk is then embedded using `sentence-transformers/all-MiniLM-L6-v2` (384-dimensional vectors). Embeddings are stored in `document_chunks.embedding` and indexed for ANN search.

---

## Stage 6 — Per-section summarisation

Each section is summarised independently via **Claude Haiku** (`claude-haiku-4-5`). The prompt includes the section title and up to `SUMMARY_MAX_CHARS` (default: 4 000) characters of section content.

Summarisation failures are **non-fatal**. If the Anthropic API call fails for a section, that section is stored with `summary=NULL` and processing continues to the next section. The document still reaches `ready` status.

---

## Stage 7 — Persistence

After all sections are processed, two sets of rows are written atomically:

- **`document_sections`** — one row per section (title, content, summary, model).
- **`document_chunks`** — one row per semantic chunk (content, token count, embedding vector).

Any previously stored chunks or sections for the document are deleted first to handle retries cleanly.

---

## Stage 8 — Status update

`Document.status` is set to `ready` and a final `db.commit()` is issued. The frontend's 4-second polling loop detects the status change and renders the chapter navigation.

---

## Failure handling

If an unrecoverable error occurs at any stage, `_fail(db, doc, reason)` is called:

- Sets `Document.status = failed`
- Stores a truncated human-readable reason in `Document.failure_reason`
- Commits and returns — the job does not retry

For transient errors (e.g., a momentary Anthropic API failure at the section level), the pipeline continues rather than failing the whole document.

---

## Configuration

| Setting | Default | Description |
|---|---|---|
| `EMBEDDING_MODEL` | `all-MiniLM-L6-v2` | Sentence-transformers model |
| `EMBEDDING_DIM` | `384` | Vector dimension |
| `SUMMARY_MODEL` | `claude-haiku-4-5` | Anthropic model for summarisation |
| `SUMMARY_MAX_CHARS` | `4000` | Max chars sent per section to the LLM |
| `CHUNK_BREAKPOINT_PERCENTILE` | `95` | Cosine distance percentile for chunk boundaries |
| `CHUNK_MAX_WORDS` | `300` | Hard upper bound on chunk word count |
