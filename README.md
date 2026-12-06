# Matter Review

Matter Review is the CEN 4010 prototype **AI Assisted Incoming Document Review**. It demonstrates how staff in the course’s Injury Law Office scenario could review bills and other incoming documents for an existing matter. The reviewer can inspect each suggestion against the original text and decide whether to approve, correct, reject, or escalate it.

[GitHub repository](https://github.com/seanobate/matter-review) · [Public browser demo](https://seanobate.github.io/matter-review/) · [Final presentation](https://seanobate.github.io/matter-review/slides/) · [Validation and traceability](docs/VALIDATION.md) · [Design decisions and AI assistance](docs/DESIGN.md)

The nine-slide presentation opens without a login. Use the arrow keys or the on-screen controls to advance. **Slide text** displays a readable version, including descriptions of screenshots. **Download PDF** saves all nine slides. The presentation is also available locally at `/slides/` when the server is running.

## Try Browser AI

Open the [public demo](https://seanobate.github.io/matter-review/), leave **Browser AI · MiniLM** selected, and select **Open therapy bill**. The first analysis downloads about 36 MB from the same site. The model runs on the visitor’s CPU in a WebAssembly worker. There is no login, API key, metered inference, or document upload to a server. Use fictional text only.

The model matches short English field labels by meaning. For example, try pasting the fictional bill below under **New document**, confirm it is fictional, and choose **Analyze document**. The text to the right of each colon is copied from the source.

```text
FICTIONAL BILL
Case ID: PI-1042
Injured party: Jordan Ellis
Billing facility: Harbor Therapy
Date patient received care: 2026-10-19
Total payable: $425.00
```

Browser AI accepts up to 4,000 characters and 40 labeled lines. It requires a browser with module workers and WebAssembly SIMD support. If the model cannot run, choose **Use Rules** to analyze the same text using standard field labels. Selecting **Rules** before opening a sample skips the model download. Each saved review identifies the method that produced it.

## Run locally

Use Node.js 22 or later and a current browser. Model files, the inference runtime, and interface assets ship with the repository. Setup needs no package installation.

```sh
git clone https://github.com/seanobate/matter-review.git
cd matter-review
node server/server.mjs
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). Browser AI and Rules can both run offline once the repository is cloned. If the port is in use, set `PORT` before starting the server and use the printed address.

### Run with on-device AI

The optional generative extraction mode uses Apple’s Foundation Models framework. It requires an Apple silicon Mac with macOS 26 or later, Apple Intelligence enabled and ready, and a matching macOS SDK from Xcode. Inference runs on the Mac without API credentials, credits, or cloud calls. The Apple option appears only in the local app when the model and helper are available.

```sh
mkdir -p .build
swiftc -parse-as-library server/local-model.swift -o .build/matter-review-model
.build/matter-review-model --check
node server/server.mjs
```

Choose **On-device AI · Apple** before selecting **Open therapy bill**. Confirm the text is fictional and select **Analyze document**. On-device AI accepts up to 4,000 characters per document. [Apple Foundation Models documentation](https://developer.apple.com/documentation/FoundationModels/generating-content-and-performing-tasks-with-foundation-models)

The Mac app reads the matter ID directly from a single labeled line such as `Matter: PI-1042` or `Case ID: PI-1042`. Apple suggests the other details. A missing, repeated, conflicting or mismatched ID requires manual matter confirmation before approval. A matching ID is still a pending suggestion.

To retry a review saved with the earlier Mac version, restart the updated local server, reload the page, open the saved bill and analyze it in Apple mode. This creates a separate review and keeps the old decisions and history intact.

## Demo walkthrough

Start in a fresh browser profile with **Browser AI · MiniLM** selected. Use only fictional data.

1. Select **Open therapy bill**. Check the highlighted October 12 date and select **Approve** for that field. The other four details remain pending. On a phone the quoted line appears above the editable value. **View source** opens it in the full document.
2. Select **Compare follow-up bill**. The second bill says October 19. Open **Earlier source** and select **Return to comparison**. Both dates could be correct if they describe separate visits.
3. Select **Escalate** and **Open follow-up queue**. Add an owner, a due date and a fictional resolution note. Choose **Mark completed**. Reload and check the task and **Approved record**. Closing the task does not approve the second date.

### Additional checks

- Reanalyze a saved document in the same matter and mode. The existing review opens.
- Open **Sample documents** and use **Choose file** to load [the incomplete bill](samples/fictional-missing-fields.txt). Confirm it is fictional and select **Analyze document**. Look for missing provider and date warnings. Change its matter ID to PI-9999 and analyze again. Approval now requires matter confirmation.
- **Export backup** saves JSON. **Restore an exported backup** adds documents with new IDs and preserves existing records.

The [sample directory](samples/) contains fictional TXT files. Use fictional data throughout. Review data is stored in the current browser. Use the workspace removal control to clear it after the demo.

## Architecture

The design adapts the course's **Document Intelligence Agentic AI Pipeline**. The browser registers a TXT document and metadata, then routes analysis to MiniLM, Rules, or the local Apple model endpoint. MiniLM classifies headings and a deterministic parser copies values and categorizes documents. The Apple model generates structured candidates. Both AI modes discard candidates without a unique verbatim quote containing the value. The chosen matter and extraction mode remain visible. The browser keeps suggestions pending until a human acts. Approvals feed the matter record, escalations open tasks, and the history records decisions. The final work product is a printable review or structured JSON export.

```mermaid
flowchart LR
  A[TXT intake and metadata] --> B{Extraction mode}
  B --> K[MiniLM in a browser worker]
  K --> E
  B --> C[Local rules]
  B --> D[Loopback server and Apple Foundation Models]
  D --> E[Validate quote and candidate value]
  C --> F[Review workbench]
  E --> F
  F -->|Approve or correct| G[Approved matter record]
  F -->|Escalate| H[Follow-up queue]
  F --> I[Decision history]
  G --> J[Print or export]
  H --> J
  I --> J
```

## Test

```sh
node --test tests/*.test.mjs
```

The automated checks cover extraction, source offsets, missing fields, duplicates, discrepancy filtering, backup validation, and live MiniLM classification of unfamiliar headings, and Apple model response validation with a test double. See the [validation record](docs/VALIDATION.md) for the browser checks and observed limitations.

## Scope and limits

TXT and pasted text are supported. MiniLM can misclassify short headings or skip unfamiliar and ambiguous labels. It expects one labeled value per line. Only the optional Apple model performs generative extraction. PDF, OCR, direct firm integrations, multi-user permissions, and automated attorney routing are outside this prototype. The reviewer name is a demo label. The public demo uses fictional data and stores reviews in the visitor’s browser. Local data is browser-scoped and the history is editable through browser tools. Exact quote matching establishes provenance, while relevance and correctness still require human review. A discrepancy can reflect separate visits rather than an error. The app handles document details and follow-up tasks. Legal decisions remain with authorized people.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review guidance and [LICENSE](LICENSE) for source terms.

The bundled third-party files have their own distribution terms. [Model and runtime sources](dist/ai/SOURCES.md) · [Interface asset sources](dist/assets/SOURCES.md)
