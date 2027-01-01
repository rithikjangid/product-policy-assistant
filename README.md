# Product and policy assistant

**[Try the live browser demo](https://rithikjangid.github.io/automation-lab/assistant.html)** · [Portfolio](https://rithikjangid.github.io/) · [Combined deployment source](https://github.com/rithikjangid/automation-lab)

No installation is required for the hosted demo. The browser downloads Python packages on first use. This demonstration searches a fictional shop handbook; it is not an official policy or a general-purpose chatbot.

An assistant for a fictional shop that answers from a small Markdown handbook. Ask about scarf care, product prices or delivery conditions. Ask about a warranty and it directs you to support because the handbook contains no warranty policy.

![Latest browser demo](https://raw.githubusercontent.com/rithikjangid/automation-lab/portfolio-previews/captures/assistant.jpg)

## API security

This sample endpoint returns only a draft or fictional handbook answer and has no account or durable mutation. Set `API_ACCESS_TOKEN` before starting the server if access should be restricted. When configured, send `Authorization: Bearer <token>`; otherwise it remains a rate-limited public sample endpoint.

- Strict request model, bounded JSON body (16 KiB), and same-origin browser request guard.
- 30 requests per minute per direct client and 240 globally, per server process; HTTP 429 with Retry-After on excess. Configure a shared gateway limiter for multi-worker or public deployment; never trust raw forwarded IP headers.
- JSON API responses are not cached and include content-type sniffing protection. There are no cookie sessions or user accounts; account lockout and session CSRF tokens are not applicable.
- Keep tokens in environment/secret storage only. Use HTTPS outside localhost. Do not expose the backend as a production service without per-tenant authorization, logging, retention, signed integration credentials where appropriate, and load/security testing. Run `python -m unittest -v` for regression tests.

## Run locally

Use Python 3.12. Open a terminal in the project folder. On Windows with PowerShell, run

```powershell
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m unittest -v
.venv\Scripts\python.exe -m uvicorn app:app
```

On macOS or Linux, run

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest -v
python -m uvicorn app:app
```

Open [the demo](http://127.0.0.1:8000/) or [the API explorer](http://127.0.0.1:8000/docs). The public browser presentation uses fictional local demo logic; API clients should use the documented authentication and JSON contract. The optional n8n workflow provides another entry point for integrations.

Use one project at a time on port 8000. No model download or API key is required for the default mode.

## How an answer is produced

1. [shop.md](shop.md) contains eight sample sections. Each has an ID, title, search terms and a passage. Restart the app after editing the handbook.
2. At startup scikit-learn builds a TF-IDF index. At query time cosine similarity ranks the sections.
3. A weak score, small gap between the best two matches, unknown content word or missing coverage triggers human review. This conservative rule may reject valid paraphrases.
4. The default answer quotes the original passage. The API returns the source ID, title and full text alongside the answer. No source means no automatic answer.

## API and n8n

POST the following JSON to `http://127.0.0.1:8000/ask`.

```json
{"question":"How do I wash my scarf?"}
```

Expect source S03 with instructions for hand washing and drying. A blank question returns HTTP 422. An unsupported topic returns HTTP 200 with `mode: human_review`.

To try the same request in n8n, import [workflow.json](workflow.json), select **Receive question**, listen for a test event and POST the JSON to the displayed URL. The HTTP Request node assumes the local n8n process can reach FastAPI on the same host. Use sample data only. A published local workflow uses the path `/webhook/ask-shop`.

## Optional local language model

If you already run Ollama locally with an installed text model, set `OLLAMA_MODEL` to that model's exact name before starting the service. For example, in PowerShell set `$env:OLLAMA_MODEL = "your-installed-model"` and restart Uvicorn.

The app sends the question and retrieved passage to the [Ollama generate endpoint](https://docs.ollama.com/api/generate) on localhost. It accepts a model response only if it exactly matches one complete source sentence. Otherwise it falls back to the full passage. The complete passage remains visible because a single sentence can omit a condition. This is constrained sentence selection, not open-ended text generation.

Tests simulate a correct model response, an invented price and a timeout. A live Ollama model was not used for these checks. The tests cover all eight source IDs, five review cases and API validation. These are development examples, not a general accuracy benchmark.

## Practice

Ask about a warranty. Then add a clearly fictional warranty section with a new ID, terms and a policy in shop.md. Restart the app and confirm the answer cites the new ID. Update the warranty tests to reflect the policy change and rerun the suite.


## Publishing updates

Edit `app.py` for Python, `index.html` for the page and its hero summary, and `project.js` or `project.css` for interactions and styling. Push to `main`. Automation Lab checks for changes every 30 minutes and refreshes the demo and portfolio after validation. Keep the standalone markers, API paths and demo selectors intact. New dependencies or files require a matching update to the lab importer. Documentation and tests stay in this repository.
