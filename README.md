# llm-code-review-using-prehook
This project adds an intelligent, automated code review layer directly into your Git workflow for Angular applications. Every time you commit code, a lightweight pre‑commit hook analyzes your staged changes using a Large Language Model (LLM) and enforces configurable quality gates in seconds.

Key Features
LLM‑Driven Code Review on Commit
Automatically reviews only the staged files using an external LLM (OpenAI / Anthropic / Gemini, etc.) via HTTP (Axios). The model and credentials are configured in a separate, git‑ignored llm-config.json file.

Sonar‑Style Technical Debt Detection
Custom prompts simulate SonarQube‑like analysis, flagging code smells, maintainability issues, potential bugs, and vulnerabilities with line‑level feedback and concrete fix suggestions.

Angular‑Aware Best Practices
Specialized rules for Angular and TypeScript:

Lifecycle and subscription management (OnDestroy, takeUntil, async pipe)
Change detection and performance patterns
Template and RxJS anti‑patterns
Strict typing, null safety, and error handling
Configurable Quality Gates
Centralized review-rules.json lets you define:

Severity thresholds that block commits (e.g. CRITICAL)
Severities that warn but allow commits (e.g. HIGH/MAJOR)
File patterns, size limits, exclusions, and max files per commit
Secure, Pluggable LLM Configuration  

All credentials and provider details live in llm-config.json, which is ignored by Git.
Supports multiple providers through a single abstraction:
OpenAI Chat Completions
Anthropic Claude
Google Gemini
Easy to switch models without changing hook logic.
Fast Feedback (Target 6–8 Seconds)
The hook is optimized to:

Only review changed, staged files
Skip large/binary files and generated assets
Enforce timeouts so developers get near‑instant feedback
Human‑Readable Console Output
On each commit, you get:

A per‑file breakdown of critical, high, and informational issues
Suggestions on how to fix each critical finding
A clear summary indicating whether the commit is blocked or allowed
Why This Project Stands Out
Instead of relying solely on traditional static analysis, this setup blends deterministic rules with LLM‑level understanding of context, architecture, and intent. It brings a “virtual senior reviewer” into every commit, helping teams:

Catch bugs and vulnerabilities earlier
Enforce team‑specific Angular/TypeScript standards
Reduce technical debt before it reaches main branches
Keep the feedback loop tight and developer‑friendly
This is not just a hook—it’s an intelligent, configurable code quality gate that lives where developers actually work: in Git.
