export const slides = [
  {
    "title": "Matter Review",
    "body": [
      "AI Assisted Incoming Document Review",
      "Sean Orgaz · CEN 4010 Final Project"
    ],
    "links": []
  },
  {
    "title": "Do these bills describe the same visit?",
    "body": [
      "Two fictional bills from Harbor Physical Therapy belong to Jordan Ellis’s case, PI-1042.",
      "Therapy bill · “Treatment date: 2026-10-12”. The reviewer approved this date.",
      "Follow-up bill · “Date of service: 2026-10-19”. The new date is pending review.",
      "The dates differ by a week. Both could be correct if the patient had two visits."
    ],
    "links": []
  },
  {
    "title": "Why intake staff need both sources",
    "body": [
      "In injury cases, paralegal Paula Dunigan Bland requested medical records and prepared bill summaries.",
      "The evidence comes from published accounts. Office staff have yet to try the prototype.",
      "Staff must attach a bill to the right case and check whether a new date changes an earlier entry.",
      "A checklist still requires retyping. A chat summary leaves staff to track approvals. This workbench keeps each decision with its source."
    ],
    "links": [
      {
        "name": "Paula Dunigan Bland, Work Experience",
        "url": "https://freelanceoftampa.com/experience/",
        "rect": [
          5.781,
          91.669,
          24.607,
          5.27
        ]
      },
      {
        "name": "Conduit Law, About Us",
        "url": "https://conduit.law/about-us",
        "rect": [
          32.264,
          91.669,
          21.872,
          5.27
        ]
      }
    ]
  },
  {
    "title": "The Document Intelligence pipeline",
    "body": [
      "Staff select a matter, load fictional text and choose how to extract the fields.",
      "Browser AI (visitor’s browser). MiniLM matches the heading by meaning. The parser copies the value.",
      "Rules (visitor’s browser). The parser recognizes a fixed set of labels and copies the value.",
      "Apple AI (compatible Mac). A rule reads the matter ID. The model suggests other fields and quotes.",
      "AI suggestions need a unique quote containing the value. Staff review each field. The browser saves their decisions and can print the record or export a backup."
    ],
    "links": [
      {
        "name": "Implementation and design decisions",
        "url": "https://github.com/seanobate/matter-review/blob/main/docs/DESIGN.md",
        "rect": [
          5.781,
          90.693,
          46.091,
          5.27
        ]
      }
    ]
  },
  {
    "title": "The reviewer can inspect both dates",
    "body": [
      "The new date is highlighted in the bill. The earlier source link opens the first bill.",
      "Jordan Ellis’s fictional bill from Harbor Physical Therapy lists a date of service of October 19, 2026, and an amount of $425.00.",
      "The suggested treatment date is pending. A warning links to October 12 in the earlier bill and asks whether both documents describe the same event."
    ],
    "links": [
      {
        "name": "Excerpts from the public Browser AI demo. View the full screen.",
        "url": "https://github.com/seanobate/matter-review/blob/main/docs/evidence/matter-review-browser-ai.png",
        "rect": [
          5.781,
          90.693,
          46.091,
          5.27
        ]
      }
    ]
  },
  {
    "title": "An unresolved date becomes a follow-up",
    "body": [
      "The reviewer can approve, correct, reject or escalate the new date. Escalation creates a task and keeps October 12 in the approved record.",
      "The completed follow-up is assigned to Demo reviewer. Its note records two separate visits and says to keep both source dates on file.",
      "Closing the task requires a note. The two visits in this example are a fictional outcome."
    ],
    "links": []
  },
  {
    "title": "What the prototype passed",
    "body": [
      "16 of 16 automated tests passed. One test ran MiniLM on unfamiliar bill headings and verified each source. Three tested the Mac app’s ID rule.",
      "Each bill returned five pending fields. The app linked the two dates and kept the completed task after a reload.",
      "When a bill omitted the provider and treatment date, the app flagged both fields.",
      "When the model download failed, choosing Rules let the reviewer continue with the original text."
    ],
    "links": [
      {
        "name": "Validation results and instructions for repeating the checks",
        "url": "https://github.com/seanobate/matter-review/blob/main/docs/VALIDATION.md",
        "rect": [
          5.781,
          90.693,
          46.091,
          5.27
        ]
      }
    ]
  },
  {
    "title": "How testing changed the design",
    "body": [
      "MiniLM first read “Insured name” as a claim number.",
      "Codex helped draft the parser and tests. The app now compares labels with examples of headings to ignore. A regression test checks this case.",
      "The model can still miss fields. A trial with intake staff could measure errors and review time on unfamiliar bills. Shared use would require access controls."
    ],
    "links": [
      {
        "name": "AI assistance, revisions and model limits",
        "url": "https://github.com/seanobate/matter-review/blob/main/docs/DESIGN.md",
        "rect": [
          5.781,
          90.693,
          46.091,
          5.27
        ]
      }
    ]
  },
  {
    "title": "Try the two-bill review",
    "body": [
      "Free public demo. No sign-in or API key. Browser AI downloads about 36 MB on first use.",
      "Open the therapy bill and approve October 12. Compare the follow-up bill, check the earlier source and escalate October 19.",
      "Accompanying report · CEN4010_Final_Solution_Design_Report.pdf"
    ],
    "links": [
      {
        "name": "Open the free public demo",
        "url": "https://seanobate.github.io/matter-review/",
        "rect": [
          5.701,
          24.026,
          88.279,
          12.357
        ]
      },
      {
        "name": "GitHub source code and local setup",
        "url": "https://github.com/seanobate/matter-review",
        "rect": [
          5.781,
          84.168,
          41.015,
          7.633
        ]
      }
    ]
  }
];
