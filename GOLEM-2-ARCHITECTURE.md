# Golem 2.0 Desktop Preview

## Baseline

The Windows runtime and application were copied from Golem Desktop 1.1.1.
The original archive remains unchanged. Existing Home, Planner, Calendar,
Memory Tree, penthouse, chat and desktop features remain in the app.

## Components

| Files | Responsibility |
| --- | --- |
| app.js, index.html | Existing application shell, routes, chat and settings |
| planner-core.js, calendar-core.js | Existing scheduling and calendar calculations |
| memory-view.js, memory-recall.js | Interactive tree and text-based retrieval |
| penthouse.js, penthouse-tools.js | Animated room and headquarters shortcuts |
| studio.js, studio.css | Workspace Center, model profiles, memory review and voice controls |
| studio-core.js | Project, task, document, workflow and agent records |
| ai-providers.cjs | Provider request formats, streaming and tool proposals |
| research-search.cjs | Wikipedia search and source links |
| document-tools.js | Office text import, Office export and PDF export |
| pdf-text.cjs | PDF text extraction using PDF.js |
| electron-main.cjs, electron-preload.cjs | Desktop lifecycle and application services |

## Data and behavior

Workspace records, model profile selections and voice preferences are
stored in the application browser profile. Provider keys entered in the
new Models panel live in the current renderer session. Existing app
settings and integrations retain their previous behavior.

Tasks record state changes and step history. They are manual checklists.
The AI can propose steps and report drafts, but it does not execute tools.
Scheduled agents create draft tasks while the application is running.
Document-triggered agents run when a document is created in the workspace.
Missed schedules create one draft when the app next opens.

Memory suggestions are reviewed before saving. Existing unclassified
facts remain unclassified. Retrieval uses keyword and alias matching with
importance and expiration metadata. The tree keeps its existing layout,
terrain, navigation and editing controls.

## Provider setup

Profiles can be assigned to conversation, research, coding, documents,
computer planning and voice. A role without a profile uses the
conversation profile when one exists. Otherwise draft requests use local
GPT-OSS. Model discovery is available through the provider API. Ollama
capabilities can be queried. Cloud model capabilities depend on the
selected model and account.

The compatible adapter accepts an API base URL such as
`https://example.org/v1`. Model requests can include an image when the
selected model supports vision. Tool proposals are returned for review.
Reasoning effort is passed to compatible providers when selected.

## Document limits

Office import extracts text. It does not preserve formatting, formulas,
images or layout. PDF import extracts up to 100 pages of existing text.
Scanned pages require OCR elsewhere. Spreadsheet export treats CSV cells as text. Slides
use a simple title and text layout. PDF export uses a basic Latin font.
Generated Office packages were checked as ZIP and XML files. Opening
them in Microsoft Office has not been verified.

## Tests

Run `node tests/run.cjs` from this directory. The suite includes the
existing planner, calendar and memory checks, provider stream tests,
task and agent state transitions, document round trips and a simulated
workspace UI mount. A local GPT-OSS request was verified through the
new provider transport.

The packaged executable was launched with a separate test profile.
Interactive UI inspection was unavailable. Cloud requests, microphone
recognition, native Office compatibility and live desktop actions remain
unverified.

## Remaining scope

The preview lacks autonomous multi-step screen interaction, OCR,
multi-monitor interpretation, unrestricted web research, OCR,
semantic embeddings, background execution while Golem is closed,
full external productivity integrations and a complete settings redesign.
The requested cybersecurity implementation and audit were not performed.
Existing security behavior was preserved without verification.
