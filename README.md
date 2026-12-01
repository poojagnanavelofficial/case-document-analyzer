# AI-Powered Criminal Case Document Analyzer

A static browser application for reviewing English case documents. The starter case and its documents are fictional. The app handles text-based PDF, TXT, Markdown and pasted text.

Serve the site locally with `python -m http.server 8000 --directory public`, then visit http://localhost:8000. Semantic search downloads the pinned Transformers.js runtime and the quantized MiniLM model on first use. PDF reading downloads a pinned PDF.js runtime. Document text and questions are processed on-device and held in browser memory.

Explicit date extraction and review cues use transparent rules. Semantic search uses normalized MiniLM vectors and ranks source passages by cosine similarity. Keyword search provides a local fallback. Exports contain original excerpts with source citations. Dates and review cues depend on wording and document structure, and scanned pages require OCR text.

The fictional case includes a self-contained three-round evidence challenge. Open the original source files, check each answer against its citation, and review the case recap. The challenge never modifies documents in the analysis workspace.
