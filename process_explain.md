# LLM‑Powered Git Pre‑Commit Code Review for Angular Projects

This guide explains how to set up an **LLM‑based pre‑commit hook** for an Angular (or general TypeScript/JavaScript) project.  
On every `git commit`, the hook:

- Collects staged files
- Sends their contents to a configurable LLM over HTTP (via Axios)
- Receives a JSON list of issues (Sonar‑style technical debt, bugs, security risks)
- Prints a summary, and (optionally) blocks the commit on critical issues

All LLM credentials and provider details live in a **git‑ignored** config file.

---

## 1. Prerequisites

- Node.js 16+
- Git
- Existing Angular or TypeScript/JavaScript project
- An LLM API (e.g. OpenAI, Anthropic, Google Gemini) and API key

---

## 2. Install Dependencies

From your project root:

```bash
npm install --save-dev husky axios
Initialize Husky (once per repo):


npx husky install
Optionally add this to package.json so Husky auto‑installs after npm install:



{
  "scripts": {
    "prepare": "husky install"
  }
}
Run it once:


npm run prepare
3. Project Structure
Create a scripts/ folder (or any folder you prefer) for the hook logic and rules:

mkdir -p scripts
Final structure (relevant parts):


your-angular-app/
├── .husky/
│   └── pre-commit
├── scripts/
│   ├── llm-reviewer.js
│   ├── pre-commit-hook.js
│   └── review-rules.json
├── llm-config.json       # local, NOT committed (git-ignored)
├── package.json
└── .gitignore
4. Git Ignore the LLM Config
Add this to .gitignore:

gitignore


# LLM configuration (contains API keys)
llm-config.json
5. LLM Configuration (llm-config.json)
Create llm-config.json in the project root (this file is NOT committed):

json


{
  "provider": "openai",
  "apiEndpoint": "https://api.openai.com/v1/chat/completions",
  "apiKey": "YOUR_API_KEY_HERE",
  "model": "gpt-4.1-mini",
  "timeout": 6000,
  "temperature": 0.2,
  "maxTokens": 1200,
  "alternativeProviders": {
    "anthropic": {
      "apiEndpoint": "https://api.anthropic.com/v1/messages",
      "model": "claude-3-sonnet-20240229"
    },
    "google": {
      "apiEndpoint": "https://generativelanguage.googleapis.com/v1/models/gemini-1.5-pro:generateContent",
      "model": "gemini-1.5-pro"
    }
  }
}
Notes:

Change provider to anthropic or google and adjust fields if you use another provider.
Keep this file out of Git for security.
6. Review Rules (scripts/review-rules.json)
This file defines:

Prompts the LLM uses
Severity thresholds
Which files to review / ignore
Response structure
Create scripts/review-rules.json:



{
  "reviewPrompts": {
    "codeQuality": "Analyze the following code changes for code quality issues. Focus on:\n1. Code complexity and readability\n2. Proper naming conventions\n3. Code duplication\n4. Best practices adherence\n5. Performance implications\n\nProvide specific line-by-line feedback in JSON format with severity (LOW, MEDIUM, HIGH, CRITICAL).",
    "sonarTechnicalDebt": "Review the following code for SonarQube technical debt violations:\n1. Code smells (complexity, duplication, maintainability)\n2. Bug-prone patterns\n3. Security vulnerabilities\n4. Angular-specific anti-patterns\n5. TypeScript best practices\n\nReturn issues in JSON format with: {\"type\": \"debt|bug|vulnerability\", \"severity\": \"INFO|MINOR|MAJOR|CRITICAL\", \"line\": number, \"message\": \"description\", \"suggestion\": \"fix\"}",
    "security": "Perform a security review on the following code:\n1. Authentication/Authorization issues\n2. Input validation vulnerabilities\n3. XSS and injection risks\n4. Sensitive data exposure\n5. Insecure dependencies usage\n\nReport critical security issues immediately.",
    "angular": "Review Angular/TypeScript-specific concerns:\n1. Component lifecycle issues\n2. Memory leaks (unsubscribed observables)\n3. Change detection problems\n4. Improper dependency injection\n5. Template performance issues\n6. RxJS misuse and subscription handling\n\nProvide actionable recommendations."
  },
  "severityThresholds": {
    "blockCommit": ["CRITICAL"],
    "warnCommit": ["HIGH", "MAJOR"],
    "infoOnly": ["MEDIUM", "MINOR", "LOW", "INFO"]
  },
  "filePatterns": {
    "typescript": [".ts", ".tsx"],
    "template": [".html"],
    "style": [".css", ".scss", ".sass", ".less"],
    "config": [".json", ".yml", ".yaml"],
    "scripts": [".js", ".mjs", ".cjs"]
  },
  "excludePatterns": [
    "node_modules/",
    "dist/",
    "build/",
    "coverage/",
    ".angular/",
    "*.spec.ts",
    "*.test.ts",
    "*.min.js",
    "*.min.css",
    "package-lock.json",
    "yarn.lock"
  ],
  "maxFileSizeKB": 100,
  "maxFilesPerCommit": 20,
  "responseFormat": {
    "expected": "json",
    "structure": {
      "issues": [
        {
          "file": "string",
          "line": "number",
          "type": "debt|bug|vulnerability|smell",
          "severity": "INFO|MINOR|MAJOR|HIGH|CRITICAL",
          "message": "string",
          "suggestion": "string",
          "category": "quality|security|performance|maintainability"
        }
      ],
      "summary": {
        "totalIssues": "number",
        "criticalCount": "number",
        "highCount": "number",
        "recommendation": "BLOCK|WARN|PASS"
      }
    }
  },
  "customRules": {
    "angular": [
      "Check for proper OnDestroy implementation with unsubscribe or takeUntil for all manual subscriptions.",
      "Verify trackBy functions in *ngFor loops on large lists to improve performance.",
      "Ensure ChangeDetectionStrategy.OnPush is used where appropriate.",
      "Check for potential memory leaks in services and components (e.g., not clearing intervals/timeouts).",
      "Validate proper async pipe usage instead of manual subscription when reasonable."
    ],
    "typescript": [
      "Enforce strict type checking and avoid 'any' where possible.",
      "Check for unreachable code and dead code.",
      "Validate proper error handling in async/await and Promise chains.",
      "Review function complexity (cyclomatic complexity < 10 where possible).",
      "Check for proper null/undefined handling and use of optional chaining."
    ],
    "security": [
      "Check for hardcoded credentials, API keys, or tokens.",
      "Validate proper sanitization and encoding of user-controlled inputs.",
      "Check for potential XSS in Angular templates (bypassSecurityTrust*, [innerHTML], etc.).",
      "Review HTTP calls for secure usage (HTTPS endpoints, proper headers).",
      "Ensure no sensitive data is logged or exposed in error messages."
    ]
  }
}
You can customize these prompts and rules per your team’s standards.

7. LLM Reviewer Module (scripts/llm-reviewer.js)
This module:

Loads llm-config.json + review-rules.json
Builds prompts
Calls the LLM via Axios
Parses JSON response
Exposes helper methods used by the pre-commit hook
Create scripts/llm-reviewer.js:

javascript

const axios = require('axios');
const fs = require('fs');
const path = require('path');

class LLMReviewer {
  constructor() {
    this.config = this.loadConfig();
    this.rules = this.loadRules();
  }

  loadConfig() {
    try {
      const configPath = path.join(process.cwd(), 'llm-config.json');
      if (!fs.existsSync(configPath)) {
        throw new Error(
          'llm-config.json not found. Please create it and add your API credentials.'
        );
      }
      return JSON.parse(fs.readFileSync(configPath, 'utf8'));
    } catch (error) {
      console.error('Error loading LLM config:', error.message);
      process.exit(1);
    }
  }

  loadRules() {
    try {
      const rulesPath = path.join(__dirname, 'review-rules.json');
      return JSON.parse(fs.readFileSync(rulesPath, 'utf8'));
    } catch (error) {
      console.error('Error loading review rules, using minimal defaults:', error.message);
      return this.getDefaultRules();
    }
  }

  getDefaultRules() {
    return {
      reviewPrompts: {
        codeQuality: 'Review code for quality issues.',
        sonarTechnicalDebt: 'Review for technical debt.'
      },
      severityThresholds: {
        blockCommit: ['CRITICAL'],
        warnCommit: ['HIGH', 'MAJOR']
      }
    };
  }

  async reviewFile(filePath, fileContent, fileExtension) {
    const prompt = this.buildReviewPrompt(fileContent, fileExtension, filePath);

    try {
      const startTime = Date.now();
      const response = await this.callLLM(prompt);
      const elapsedTime = Date.now() - startTime;

      console.log(`LLM review completed in ${elapsedTime}ms for ${filePath}`);
      if (elapsedTime > 8000) {
        console.warn(`Review for ${filePath} took ${elapsedTime}ms (exceeds 8s target)`);
      }

      return this.parseResponse(response, filePath);
    } catch (error) {
      console.error(`Error reviewing ${filePath}:`, error.message);
      return {
        issues: [],
        summary: { totalIssues: 0, criticalCount: 0, highCount: 0, recommendation: 'PASS' }
      };
    }
  }

  buildReviewPrompt(content, fileExtension, filePath) {
    const prompts = this.rules.reviewPrompts || {};
    let reviewPrompt = prompts.codeQuality || 'Review this code for issues.';
    if ((fileExtension === '.ts' || fileExtension === '.tsx') && prompts.angular) {
      reviewPrompt = prompts.angular;
    }

    return `
You are an expert code reviewer. ${reviewPrompt}

Repository file path: ${filePath}
File extension: ${fileExtension}
Current timestamp: ${new Date().toISOString()}

Code to review:
\`\`\`${fileExtension.substring(1) || 'txt'}
${content}
\`\`\`

IMPORTANT:
Respond ONLY with valid JSON matching this exact structure:

{
  "issues": [
    {
      "file": "string (file name or path)",
      "line": number,
      "type": "debt|bug|vulnerability|smell",
      "severity": "INFO|MINOR|MAJOR|HIGH|CRITICAL",
      "message": "Brief description of the issue",
      "suggestion": "Concrete suggestion to fix the issue",
      "category": "quality|security|performance|maintainability"
    }
  ],
  "summary": {
    "totalIssues": number,
    "criticalCount": number,
    "highCount": number,
    "recommendation": "BLOCK|WARN|PASS"
  }
}

Rules:
1. If no issues found, return "issues": [] and summary counts = 0, recommendation = "PASS".
2. Use CRITICAL only for issues that must block the commit (e.g. serious security or major bugs).
3. Use HIGH/MAJOR for serious issues that should be fixed soon.
4. Always try to give accurate line numbers based on the code.
5. Be concise but specific in "message" and "suggestion".
6. JSON only, no extra explanation or text.`;
  }

  async callLLM(prompt) {
    const { provider, apiEndpoint, apiKey, model, timeout, temperature, maxTokens } = this.config;

    let headers = {
      'Content-Type': 'application/json'
    };

    let payload;

    switch (provider) {
      case 'openai':
        headers = {
          ...headers,
          Authorization: `Bearer ${apiKey}`
        };
        payload = {
          model: model || 'gpt-4.1-mini',
          messages: [
            {
              role: 'system',
              content: 'You are a strict code-review assistant. Always respond with valid JSON only.'
            },
            { role: 'user', content: prompt }
          ],
          temperature: temperature ?? 0.2,
          max_tokens: maxTokens ?? 1200
        };
        break;

      case 'anthropic':
        headers = {
          ...headers,
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01'
        };
        payload = {
          model: model || 'claude-3-sonnet-20240229',
          max_tokens: maxTokens ?? 1200,
          messages: [{ role: 'user', content: prompt }]
        };
        break;

      case 'google':
        headers = {
          ...headers,
          'x-goog-api-key': apiKey
        };
        payload = {
          contents: [
            {
              parts: [{ text: prompt }]
            }
          ],
          generationConfig: {
            temperature: temperature ?? 0.2,
            maxOutputTokens: maxTokens ?? 1200
          }
        };
        break;

      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }

    const response = await axios.post(apiEndpoint, payload, {
      headers,
      timeout: timeout ?? 6000
    });

    return this.extractContent(response.data, provider);
  }

  extractContent(data, provider) {
    switch (provider) {
      case 'openai':
        return data.choices?.[0]?.message?.content || '';
      case 'anthropic':
        return data.content?.[0]?.text || '';
      case 'google':
        return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      default:
        return '';
    }
  }

  parseResponse(responseText, filePath) {
    try {
      if (!responseText || typeof responseText !== 'string') {
        throw new Error('Empty response from LLM');
      }

      const jsonMatch = responseText.match(/\{[\s\S]*\}$/);
      const jsonString = jsonMatch ? jsonMatch[0] : responseText;

      const parsed = JSON.parse(jsonString);

      if (!Array.isArray(parsed.issues) || typeof parsed.summary !== 'object') {
        throw new Error('Invalid response structure from LLM');
      }

      parsed.issues = parsed.issues.map((i) => ({
        file: i.file || filePath,
        ...i
      }));

      parsed.summary.totalIssues =
        parsed.summary.totalIssues ?? parsed.issues.length;
      parsed.summary.criticalCount =
        parsed.summary.criticalCount ??
        parsed.issues.filter((i) => i.severity === 'CRITICAL').length;
      parsed.summary.highCount =
        parsed.summary.highCount ??
        parsed.issues.filter((i) => i.severity === 'HIGH' || i.severity === 'MAJOR').length;
      parsed.summary.recommendation = parsed.summary.recommendation || 'PASS';

      return parsed;
    } catch (error) {
      console.error('Failed to parse LLM response:', error.message);
      console.log('Raw response (first 400 chars):');
      console.log(String(responseText).slice(0, 400));
      return {
        issues: [],
        summary: { totalIssues: 0, criticalCount: 0, highCount: 0, recommendation: 'PASS' }
      };
    }
  }

  shouldBlockCommit(issues) {
    const blockLevels = this.rules.severityThresholds?.blockCommit || ['CRITICAL'];
    return issues.some((issue) => blockLevels.includes(issue.severity));
  }

  shouldWarnCommit(issues) {
    const warnLevels = this.rules.severityThresholds?.warnCommit || ['HIGH', 'MAJOR'];
    return issues.some((issue) => warnLevels.includes(issue.severity));
  }
}

module.exports = LLMReviewer;
8. Pre‑Commit Hook Logic (scripts/pre-commit-hook.js)
This script:

Gets staged files
Filters them (size, patterns, etc.)
Calls LLMReviewer for each file
Aggregates and prints results
Optionally blocks the commit on critical issues
Create scripts/pre-commit-hook.js:

javascript

#!/usr/bin/env node

const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const LLMReviewer = require('./llm-reviewer');

class PreCommitHook {
  constructor() {
    this.reviewer = new LLMReviewer();
    this.stagedFiles = this.getStagedFilesInternal();
    this.results = {
      filesReviewed: 0,
      totalIssues: 0,
      criticalIssues: 0,
      highIssues: 0,
      blocked: false,
      warnings: []
    };
  }

  getStagedFilesInternal() {
    try {
      const output = execSync('git diff --cached --name-only --diff-filter=ACM', {
        encoding: 'utf8'
      });
      const allFiles = output
        .split('\n')
        .map((f) => f.trim())
        .filter((f) => !!f && fs.existsSync(f));

      const filtered = [];
      for (const file of allFiles) {
        if (this.shouldReviewFile(file, filtered.length)) {
          filtered.push(file);
        }
      }
      return filtered;
    } catch (error) {
      console.error('Error getting staged files:', error.message);
      return [];
    }
  }
