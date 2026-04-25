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
      warnings: [],
    };
  }

  getStagedFilesInternal() {
    try {
      const output = execSync('git diff --cached --name-only --diff-filter=ACM', {
        encoding: 'utf8',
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

  shouldReviewFile(filePath, alreadySelectedCount) {
    const rules = this.reviewer.rules || {};

    const excludePatterns = rules.excludePatterns || [];
    if (excludePatterns.some((p) => this.matchesPattern(filePath, p))) {
      return false;
    }

    try {
      const stats = fs.statSync(filePath);
      const maxSizeKB = rules.maxFileSizeKB || 100;
      if (stats.size > maxSizeKB * 1024) {
        console.log(`Skipping ${filePath} - size > ${maxSizeKB}KB`);
        return false;
      }
    } catch {
      return false;
    }

    const maxFiles = rules.maxFilesPerCommit || 20;
    if (alreadySelectedCount >= maxFiles) {
      return false;
    }

    // Optional: only certain extensions
    const ext = path.extname(filePath).toLowerCase();
    const patterns = rules.filePatterns || {};
    const flat = Object.values(patterns).flat();
    if (flat.length > 0 && !flat.includes(ext)) {
      // if filePatterns is defined, filter by it
      return false;
    }

    return true;
  }

  matchesPattern(filePath, pattern) {
    if (pattern.endsWith('/')) {
      return filePath.startsWith(pattern);
    }
    if (pattern.startsWith('*.')) {
      return filePath.toLowerCase().endsWith(pattern.slice(1).toLowerCase());
    }
    return filePath.includes(pattern);
  }

  getFileExtension(filePath) {
    return path.extname(filePath).toLowerCase();
  }

  getFileContent(filePath) {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch (error) {
      console.error(`Error reading ${filePath}:`, error.message);
      return '';
    }
  }

  async reviewStagedFiles() {
    const startTime = Date.now();
    console.log('Starting LLM code review for staged files...');
    console.log(`Files to review: ${this.stagedFiles.length}`);

    const reviewPromises = this.stagedFiles.map(async (filePath) => {
      const fileExtension = this.getFileExtension(filePath);
      const fileContent = this.getFileContent(filePath);
      if (!fileContent) return null;

      const result = await this.reviewer.reviewFile(filePath, fileContent, fileExtension);

      this.results.filesReviewed++;
      this.results.totalIssues += result.summary.totalIssues || 0;
      this.results.criticalIssues += result.summary.criticalCount || 0;
      this.results.highIssues += result.summary.highCount || 0;

      if (this.reviewer.shouldBlockCommit(result.issues)) {
        this.results.blocked = true;
      }

      if (this.reviewer.shouldWarnCommit(result.issues)) {
        this.results.warnings.push({
          file: filePath,
          issues: result.issues.filter((issue) =>
            ['HIGH', 'MAJOR', 'CRITICAL'].includes(issue.severity)
          ),
        });
      }

      this.displayFileIssues(filePath, result.issues);
      return result;
    });

    await Promise.all(reviewPromises);

    const totalTime = Date.now() - startTime;
    this.displaySummary(totalTime);

    return this.results;
  }

  displayFileIssues(filePath, issues) {
    if (!issues || issues.length === 0) return;

    const criticalIssues = issues.filter((i) => i.severity === 'CRITICAL');
    const highIssues = issues.filter((i) => i.severity === 'HIGH' || i.severity === 'MAJOR');
    const otherIssues = issues.filter(
      (i) => !['CRITICAL', 'HIGH', 'MAJOR'].includes(i.severity)
    );

    if (criticalIssues.length > 0) {
      console.log(`\n[CRITICAL] Issues in ${filePath}:`);
      criticalIssues.forEach((issue) => {
        console.log(`  Line ${issue.line}: ${issue.message}`);
        console.log(`  Fix: ${issue.suggestion}`);
      });
    }

    if (highIssues.length > 0) {
      console.log(`\n[HIGH] Issues in ${filePath}:`);
      highIssues.forEach((issue) => {
        console.log(`  Line ${issue.line}: ${issue.message}`);
      });
    }

    if (otherIssues.length > 0) {
      console.log(`\n[INFO] Other issues in ${filePath}: ${otherIssues.length} found`);
    }
  }

  displaySummary(totalTime) {
    console.log('\n============================================================');
    console.log('CODE REVIEW SUMMARY');
    console.log('============================================================');
    console.log(`Total time: ${totalTime}ms`);
    console.log(`Files reviewed: ${this.results.filesReviewed}`);
    console.log(`Total issues: ${this.results.totalIssues}`);
    console.log(`Critical issues: ${this.results.criticalIssues}`);
    console.log(`High issues: ${this.results.highIssues}`);

    if (this.results.blocked) {
      console.log('\nCOMMIT BLOCKED: Critical issues found.');
      console.log('Fix the critical issues and try committing again.');
      process.exit(1);
    }

    if (this.results.warnings.length > 0) {
      console.log('\nWARNING: High-severity issues found.');
      this.results.warnings.forEach((warning) => {
        console.log(`\n  File: ${warning.file}`);
        warning.issues.forEach((issue) => {
          console.log(`    Line ${issue.line}: ${issue.message}`);
        });
      });
    }

    if (!this.results.blocked) {
      console.log('\nAll blocking checks passed. Commit allowed.');
    }

    if (totalTime > 8000) {
      console.log('\nPERFORMANCE NOTE: Review took longer than 8 seconds.');
    }
  }
}

(async () => {
  try {
    const hook = new PreCommitHook();

    if (hook.stagedFiles.length === 0) {
      console.log('No staged files to review.');
      process.exit(0);
    }

    await hook.reviewStagedFiles();

    if (!hook.results.blocked) {
      process.exit(0);
    }
  } catch (error) {
    console.error('Pre-commit hook error:', error.message);
    process.exit(1);
  }
})();
