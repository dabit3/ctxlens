#!/usr/bin/env node

const { program } = require('commander');
const { analyzeContext } = require('../lib/analyzer');
const { formatReport, formatJson, formatCompact } = require('../lib/formatter');
const { version } = require('../package.json');

program
  .name('ctxlens')
  .description('Context Window Analyzer - Understand what fills your LLM context')
  .version(version);

program
  .argument('[paths...]', 'Files or directories to analyze', ['.'])
  .option('-m, --model <model>', 'Tokenizer model (gpt-4, gpt-3.5, claude)', 'gpt-4')
  .option('-w, --window <size>', 'Context window size to compare against', '128000')
  .option('-e, --exclude <patterns>', 'Glob patterns to exclude (comma-separated)', '')
  .option('-i, --include <patterns>', 'Only include these patterns (comma-separated)', '')
  .option('--top <n>', 'Show top N files by token count', '20')
  .option('--json', 'Output as JSON')
  .option('--compact', 'Compact output (just totals)')
  .option('--by-type', 'Group results by file type')
  .option('--suggest', 'Include optimization suggestions')
  .option('--mcp', 'Analyze as MCP tool definitions (estimate tool overhead)')
  .option('--gitignore', 'Respect .gitignore patterns', true)
  .option('--no-gitignore', 'Ignore .gitignore patterns')
  .action(async (paths, options) => {
    try {
      const excludePatterns = options.exclude ? options.exclude.split(',').map(p => p.trim()) : [];
      const includePatterns = options.include ? options.include.split(',').map(p => p.trim()) : [];
      
      const result = await analyzeContext(paths, {
        model: options.model,
        windowSize: parseInt(options.window, 10),
        excludePatterns,
        includePatterns,
        topN: parseInt(options.top, 10),
        byType: options.byType,
        suggest: options.suggest,
        mcp: options.mcp,
        respectGitignore: options.gitignore,
      });

      if (options.json) {
        console.log(formatJson(result));
      } else if (options.compact) {
        console.log(formatCompact(result));
      } else {
        console.log(formatReport(result));
      }
    } catch (error) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

program.parse();
