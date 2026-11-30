# Matter Review

Matter Review is the CEN 4010 prototype **AI Assisted Incoming Document Review**. It demonstrates how staff in the course’s Injury Law Office scenario could review bills and other incoming documents for an existing matter. The reviewer can inspect each suggestion against the original text and decide whether to approve, correct, reject, or escalate it.

[GitHub repository](https://github.com/seanobate/matter-review) · [Public browser demo](https://seanobate.github.io/matter-review/) · [Validation and traceability](docs/VALIDATION.md) · [Design decisions and AI assistance](docs/DESIGN.md)

## Run locally

Use Node.js 22 or later and a current browser. The project has no package dependencies.

```sh
git clone https://github.com/seanobate/matter-review.git
cd matter-review
node server/server.mjs
```

Open [http://127.0.0.1:4173](http://127.0.0.1:4173). The app starts in Rules mode and can be demonstrated offline. If the port is in use, set `PORT` before starting the server and use the printed address.

### Run with on-device AI

Live extraction uses Apple’s Foundation Models framework. It requires an Apple silicon Mac with macOS 26 or later, Apple Intelligence enabled and ready, and a matching macOS SDK from Xcode. Inference runs on the Mac without API credentials, credits, or cloud calls. The [public browser demo](https://seanobate.github.io/matter-review/) opens without sign-in and uses Rules mode. Rules mode also runs locally on other operating systems.

```sh
mkdir -p .build
swiftc -parse-as-library server/local-model.swift -o .build/matter-review-model
.build/matter-review-model --check
node server/server.mjs
```

In the app, open **Therapy bill**, choose **On-device AI** under **Extraction mode**, confirm the text is fictional, and select **Analyze document**. If Apple Intelligence or the helper is unavailable, the app starts in Rules mode. On-device AI accepts up to 4,000 characters per document. [Apple Foundation Models documentation](https://developer.apple.com/documentation/FoundationModels/generating-content-and-performing-tasks-with-foundation-models)

## Demo walkthrough

1. Open **Therapy bill**. Expand **Treatment date**, select **View source** to highlight the exact passage, and approve it. Open **Approved record** to see the accepted value.
2. Return to **Document review**, choose **Sample documents**, then open **Follow-up bill**. Expand **Treatment date**, open the earlier source, and select **Return to comparison**. Escalate the date and open **Follow-up queue**. Add an owner, due date, and resolution note, then complete it.
3. Reopen the document from **Saved documents** and analyze it again in the same mode. The existing review opens and no extra record is created.
4. Under **Sample documents**, use **Choose file** to upload [the fictional bill with missing fields](samples/fictional-missing-fields.txt). Check that the missing provider and treatment date are flagged. Edit its matter line to an unmatched ID and analyze it again to demonstrate the matter confirmation step.
5. Reload the page and confirm the records and follow-ups persist. Use **Export backup** to save JSON. **Restore an exported backup** adds documents whose IDs are absent and preserves existing records.

The [sample directory](samples/) contains fictional TXT files. Use fictional data throughout. Review data is stored in the current browser. Use the workspace removal control to clear it after the demo.

## Architecture

The design adapts the course's **Document Intelligence Agentic AI Pipeline**. The browser registers a TXT document and metadata, then calls the rules extractor or the local model endpoint. The model endpoint accepts only a fixed extraction schema and discards candidates without a unique verbatim quote containing the value. The chosen matter and extraction mode remain visible. The browser keeps suggestions pending until a human acts. Approvals feed the matter record, escalations open tasks, and the history records decisions. The final work product is a printable review or structured JSON export.

```mermaid
flowchart LR
  A[TXT intake and metadata] --> B{Extraction mode}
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

The automated checks cover extraction, source offsets, missing fields, duplicates, discrepancy filtering, backup validation, and valid and failed model response handling with a test double. See the [validation record](docs/VALIDATION.md) for the browser checks and observed limitations.

## Scope and limits

TXT and pasted text are supported. PDF, OCR, direct firm integrations, multi-user permissions, and automated attorney routing are outside this prototype. The reviewer name is a demo label. The public demo uses fictional data and stores reviews in the visitor’s browser. Local data is browser-scoped and the history is editable through browser tools. Exact quote matching establishes provenance, while relevance and correctness still require human review. A discrepancy can reflect separate visits rather than an error. The app handles document details and follow-up tasks. Legal decisions remain with authorized people.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review guidance and [LICENSE](LICENSE) for source terms.
