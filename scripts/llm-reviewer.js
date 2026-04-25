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
          'llm-config.json not found. Please copy from llm-config.json.template and add your API credentials.'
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
        sonarTechnicalDebt: 'Review for technical debt.',
      },
      severityThresholds: {
        blockCommit: ['CRITICAL'],
        warnCommit: ['HIGH', 'MAJOR'],
      },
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
        summary: { totalIssues: 0, criticalCount: 0, highCount: 0, recommendation: 'PASS' },
      };
    }
  }

  buildReviewPrompt(content, fileExtension, filePath) {
    const prompts = this.rules.reviewPrompts || {};
    let reviewPrompt = prompts.codeQuality || 'Review this code for issues.';
    if ((fileExtension === '.ts' || fileExtension === '.tsx') && prompts.angular) {
      reviewPrompt = prompts.angular;
    }

    const structure = this.rules.responseFormat?.structure || {
      issues: [],
      summary: {
        totalIssues: 0,
        criticalCount: 0,
        highCount: 0,
        recommendation: 'BLOCK|WARN|PASS',
      },
    };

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
2. Use CRITICAL only for issues that must block the commit (e.g. security or major bugs).
3. Use HIGH/MAJOR for serious issues that should be fixed soon.
4. Always try to give accurate line numbers based on the code.
5. Be concise but specific in "message" and "suggestion".
6. JSON only, no extra explanation or text.`;
  }

  async callLLM(prompt) {
    const { provider, apiEndpoint, apiKey, model, timeout, temperature, maxTokens } = this.config;

    let headers = {
      'Content-Type': 'application/json',
    };

    let payload;

    switch (provider) {
      case 'openai':
        headers = {
          ...headers,
          Authorization: `Bearer ${apiKey}`,
        };
        payload = {
          model: model || 'gpt-4.1-mini',
          messages: [
            {
              role: 'system',
              content: 'You are a strict code-review assistant. Always respond with valid JSON only.',
            },
            { role: 'user', content: prompt },
          ],
          temperature: temperature ?? 0.2,
          max_tokens: maxTokens ?? 1200,
        };
        break;

      case 'anthropic':
        headers = {
          ...headers,
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        };
        payload = {
          model: model || 'claude-3-sonnet-20240229',
          max_tokens: maxTokens ?? 1200,
          messages: [{ role: 'user', content: prompt }],
        };
        break;

      case 'google':
        headers = {
          ...headers,
          'x-goog-api-key': apiKey,
        };
        payload = {
          contents: [
            {
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: temperature ?? 0.2,
            maxOutputTokens: maxTokens ?? 1200,
          },
        };
        break;

      default:
        throw new Error(`Unsupported provider: ${provider}`);
    }

    const response = await axios.post(apiEndpoint, payload, {
      headers,
      timeout: timeout ?? 6000,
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

      // Try to extract JSON if there is extra text around it
      const jsonMatch = responseText.match(/\{[\s\S]*\}$/);
      const jsonString = jsonMatch ? jsonMatch[0] : responseText;

      const parsed = JSON.parse(jsonString);

      if (!Array.isArray(parsed.issues) || typeof parsed.summary !== 'object') {
        throw new Error('Invalid response structure from LLM');
      }

      // Ensure file field is filled in
      parsed.issues = parsed.issues.map((i) => ({
        file: i.file || filePath,
        ...i,
      }));

      parsed.summary.totalIssues = parsed.summary.totalIssues ?? parsed.issues.length;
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
        summary: { totalIssues: 0, criticalCount: 0, highCount: 0, recommendation: 'PASS' },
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
