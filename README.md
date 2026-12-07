# Matter Review

Two therapy bills for the same case list different treatment dates. Do they describe separate visits? Matter Review helps an intake reviewer at an injury law office compare the original entries, decide what goes into the case record and track questions that need follow-up.

[**Open the public demo**](https://seanobate.github.io/matter-review/) · [Local setup](#run-locally) · [Validation and traceability](docs/VALIDATION.md) · [Design decisions and AI assistance](docs/DESIGN.md)

![The highlighted date on a fictional bill beside the earlier approved date and pending suggestion](docs/evidence/matter-review-browser-ai.png)

## Demo walkthrough

To replay without changing existing reviews, choose **Start fresh in a new tab** above the bill list. Practice reviews use tab storage and survive a reload. The demo opens on case **PI-1042** as **Demo Reviewer**. No login, API key or payment is required. The examples are fictional, and your decisions stay in this browser.

1. In **Document review** (**Review** on phones), select **Open therapy bill**. Check October 12 against the highlighted line. **Approve date & compare** approves that date and opens the follow-up bill. The other four fields on the first bill remain pending.
2. The approved and suggested dates appear together, marked **7 days apart**. Use **Earlier source** and **Return to comparison** to inspect the first bill. Select **Flag for follow-up** to open a task for the second date.
3. Add a note, then select **Mark completed**. The assignee and due date are optional. For a fictional outcome, try “I compared both dates. I can’t tell if there were two visits, so I left October 19 unapproved.”
4. Select **View approved record**. Only October 12 belongs in the record at this point. Completing a task records the note and leaves October 19 unapproved. Reload and check **Saved**, **Follow-ups** and **Approved** to see what persisted.

### Work with your own fictional bill

Drop one UTF-8 TXT file (up to 1 MB) into the upload area or select **Choose file**. In **File and document details**, choose a sender and category, or use **Add new** to save a choice for reuse. Leave the category on **Suggest from text** for automatic classification. A duplicate opens its existing review. Changes to saved metadata appear in its history.

In **Case bills**, search by name, provider, source date or amount. Filter by date status or sort by name or source date. **Calendar** places bills on their verified YYYY-MM-DD treatment dates. Select a marked day to open its bills. Unverified and differently formatted dates are listed separately. A correction never changes the original date on this calendar. Other document types remain available in **Saved documents**, which also supports search, filtering and sorting.

Use the Back arrow to return to the previous screen in the current case. The return path stays in memory for this visit. Red asterisks mark required entries. An open follow-up can be saved without a resolution note, but a note is required to complete it.

### Try a blocked approval

On the **Approved** screen for PI-1042, or above the bill list in **Review**, select **Review ID mismatch**. The sample lists PI-9999 and omits the provider and treatment date. Select **Approve** for the amount. Approval is blocked. **Confirm selected case** opens a warning dialog. **Keep blocked** or Escape cancels. A deliberate override unlocks approval without approving a field. Leave the mismatch unconfirmed and check that the amount stays out of **Approved**.

## Try Browser AI

Select the case at the top left. The settings gear at the top right lets you change the reviewer name and extraction mode. **Browser AI · MiniLM** is the default. The first analysis downloads about 36 MB from the same site. MiniLM runs in a WebAssembly worker on your device. The public demo never sends the document to a server. Select **Rules** before opening a sample to skip the model download.

To try unfamiliar headings, select **Paste text instead** on the home screen or **New document** in a review and paste the bill below. Confirm that the text is fictional and choose **Analyze document**. Editing the text clears that confirmation. MiniLM matches the heading by meaning and the parser copies the value to the right of the colon.

```text
FICTIONAL BILL
Case ID: PI-1042
Injured party: Jordan Ellis
Billing facility: Harbor Therapy
Date patient received care: 2026-10-19
Total payable: $425.00
```

Browser AI accepts up to 4,000 characters and 40 labeled lines. It requires module workers and WebAssembly SIMD. If the model cannot run, **Use Rules** keeps the text and checks standard headings. Each saved review identifies the method used.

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

Choose **On-device AI · Apple** in review settings. To test a [fictional bill](samples/fictional-medical-bill.txt), use **Choose file**, confirm the text is fictional and select **Analyze document**. On-device AI accepts up to 4,000 characters per document. [Apple Foundation Models documentation](https://developer.apple.com/documentation/FoundationModels/generating-content-and-performing-tasks-with-foundation-models)

The Mac app reads the matter ID directly from a single labeled line such as `Matter: PI-1042` or `Case ID: PI-1042`. Apple suggests the other details. A missing, repeated, conflicting or mismatched ID requires manual matter confirmation before approval. A matching ID is still a pending suggestion.

To retry a review saved with the earlier Mac version, restart the updated local server, reload the page, open the saved bill and analyze it in Apple mode. This creates a separate review and keeps the old decisions and history intact.

## Additional checks

- Reanalyze a saved document in the same matter and mode. The existing review opens.
- In **Document review**, use **Choose file** to load [an incomplete bill with the correct ID](samples/fictional-missing-fields.txt). Confirm it is fictional and select **Analyze document**. Look for missing provider and date warnings.
- In **Approved**, **Export backup** saves JSON. In **Saved**, **Restore an exported backup** adds missing reviews and preserves current decisions for reviews already saved.

Use only [fictional TXT files](samples/) or invented text. **Remove this browser workspace** under **Approved** clears all cases stored by the app in this browser. Export a backup first if you want to keep your decisions.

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
  F -->|Flag for follow-up| H[Follow-up queue]
  F --> I[Decision history]
  G --> J[Print or export]
  H --> J
  I --> J
```

## Test

```sh
node --test tests/*.test.mjs
```

The optional browser check in [scripts/check-workspace.cjs](scripts/check-workspace.cjs) exercises the forms and calendar in isolated Chrome contexts at three widths. With the app running and Playwright plus Chromium installed in your test environment, run `node scripts/check-workspace.cjs`. Pass the public demo URL as the first argument to check the hosted build. Production has no Playwright dependency.


The tests cover exact source locations, missing fields, duplicates, discrepancy filtering and backup validation. They run the bundled MiniLM model on unfamiliar headings and simulate Apple responses to test validation and the case ID rule. See the [validation record](docs/VALIDATION.md) for browser checks and observed limitations.

## Scope and limits

TXT and pasted text are supported. MiniLM can misclassify short headings or skip unfamiliar and ambiguous labels. It expects one labeled value per line. Only the optional Apple model performs generative extraction. PDF, OCR, direct firm integrations, multi-user permissions, and automated attorney routing are outside this prototype. The reviewer name is a demo label. The public demo uses fictional data and stores reviews in the visitor’s browser. Local data is browser-scoped and the history is editable through browser tools. Exact quote matching establishes provenance, while relevance and correctness still require human review. A discrepancy can reflect separate visits rather than an error. The app handles document details and follow-up tasks. Legal decisions remain with authorized people.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development and review guidance and [LICENSE](LICENSE) for source terms.

The bundled third-party files have their own distribution terms. [Model and runtime sources](dist/ai/SOURCES.md) · [Interface asset sources](dist/assets/SOURCES.md)

## Course materials

CEN 4010 final project, **AI Assisted Incoming Document Review**. [GitHub repository](https://github.com/seanobate/matter-review) · [Final presentation](https://seanobate.github.io/matter-review/slides/). The slides show the earlier interface and are available locally at `/slides/`. Use the [walkthrough above](#demo-walkthrough) for the current controls.
