const chalk = require('chalk');
const Table = require('cli-table3');

function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toString();
}

function formatBytes(bytes) {
  if (bytes >= 1048576) return (bytes / 1048576).toFixed(1) + ' MB';
  if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return bytes + ' B';
}

function formatPercent(ratio) {
  return (ratio * 100).toFixed(1) + '%';
}

function getUtilizationColor(utilization) {
  if (utilization > 1) return chalk.red;
  if (utilization > 0.8) return chalk.yellow;
  if (utilization > 0.5) return chalk.cyan;
  return chalk.green;
}

function formatProgressBar(utilization, width = 30) {
  const filled = Math.min(Math.round(utilization * width), width);
  const empty = width - filled;
  const color = getUtilizationColor(utilization);
  
  const bar = color('█'.repeat(filled)) + chalk.gray('░'.repeat(empty));
  return `[${bar}]`;
}

function formatReport(result) {
  const { summary, topFiles, typeBreakdown, suggestions, mcpAnalysis } = result;
  const lines = [];
  
  // Header
  lines.push('');
  lines.push(chalk.bold.cyan('  CONTEXT WINDOW ANALYSIS'));
  lines.push(chalk.gray('  ─'.repeat(25)));
  lines.push('');
  
  // Summary box
  const utilizationColor = getUtilizationColor(summary.utilization);
  
  lines.push(chalk.bold('  Summary'));
  lines.push(`    Model:        ${chalk.white(summary.model)}`);
  lines.push(`    Window Size:  ${chalk.white(formatNumber(summary.windowSize))} tokens`);
  lines.push(`    Files:        ${chalk.white(summary.totalFiles)}`);
  lines.push(`    Total Size:   ${chalk.white(formatBytes(summary.totalBytes))}`);
  lines.push('');
  
  // Token usage with progress bar
  lines.push(chalk.bold('  Token Usage'));
  lines.push(`    Used:         ${utilizationColor(formatNumber(summary.totalTokens))} tokens`);
  lines.push(`    Remaining:    ${summary.remaining > 0 ? chalk.green(formatNumber(summary.remaining)) : chalk.red('EXCEEDED by ' + formatNumber(-summary.remaining))} tokens`);
  lines.push(`    Utilization:  ${formatProgressBar(summary.utilization)} ${utilizationColor(formatPercent(summary.utilization))}`);
  lines.push('');
  
  // Type breakdown
  if (typeBreakdown) {
    lines.push(chalk.bold('  By File Type'));
    
    const typeTable = new Table({
      head: [chalk.cyan('Type'), chalk.cyan('Files'), chalk.cyan('Tokens'), chalk.cyan('% of Total')],
      style: { head: [], border: [] },
      chars: {
        'top': '', 'top-mid': '', 'top-left': '', 'top-right': '',
        'bottom': '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
        'left': '    ', 'left-mid': '', 'mid': '', 'mid-mid': '',
        'right': '', 'right-mid': '', 'middle': ' │ '
      },
    });
    
    const sortedTypes = Object.entries(typeBreakdown)
      .sort((a, b) => b[1].tokens - a[1].tokens)
      .slice(0, 10);
    
    sortedTypes.forEach(([type, data]) => {
      const pct = data.tokens / summary.totalTokens;
      typeTable.push([
        type,
        data.files.toString(),
        formatNumber(data.tokens),
        formatPercent(pct),
      ]);
    });
    
    lines.push(typeTable.toString());
    lines.push('');
  }
  
  // Top files
  lines.push(chalk.bold('  Largest Files'));
  
  const fileTable = new Table({
    head: [chalk.cyan('File'), chalk.cyan('Tokens'), chalk.cyan('Lines'), chalk.cyan('% Window')],
    style: { head: [], border: [] },
    chars: {
      'top': '', 'top-mid': '', 'top-left': '', 'top-right': '',
      'bottom': '', 'bottom-mid': '', 'bottom-left': '', 'bottom-right': '',
      'left': '    ', 'left-mid': '', 'mid': '', 'mid-mid': '',
      'right': '', 'right-mid': '', 'middle': ' │ '
    },
    colWidths: [50, 12, 8, 12],
    wordWrap: true,
  });
  
  topFiles.forEach(file => {
    const pctWindow = file.tokens / summary.windowSize;
    const pctColor = pctWindow > 0.1 ? chalk.yellow : chalk.white;
    
    fileTable.push([
      file.relativePath.length > 45 
        ? '...' + file.relativePath.slice(-42) 
        : file.relativePath,
      formatNumber(file.tokens),
      file.lines.toString(),
      pctColor(formatPercent(pctWindow)),
    ]);
  });
  
  lines.push(fileTable.toString());
  lines.push('');
  
  // MCP Analysis
  if (mcpAnalysis && mcpAnalysis.estimatedTools > 0) {
    lines.push(chalk.bold('  MCP Tool Analysis'));
    lines.push(`    MCP-related files:  ${mcpAnalysis.mcpFiles}`);
    lines.push(`    Estimated tools:    ${mcpAnalysis.estimatedTools}`);
    lines.push(`    Tool overhead:      ~${formatNumber(mcpAnalysis.estimatedOverhead)} tokens`);
    lines.push(chalk.gray(`    (Tools add ~350 tokens each to context)`));
    lines.push('');
  }
  
  // Suggestions
  if (suggestions && suggestions.length > 0) {
    lines.push(chalk.bold('  Optimization Suggestions'));
    
    suggestions.forEach(s => {
      const icon = s.type === 'error' ? chalk.red('✗') 
                 : s.type === 'warning' ? chalk.yellow('⚠')
                 : chalk.blue('→');
      lines.push(`    ${icon} ${s.message}`);
      if (s.files) {
        s.files.slice(0, 3).forEach(f => {
          lines.push(chalk.gray(`      - ${f}`));
        });
        if (s.files.length > 3) {
          lines.push(chalk.gray(`      ... and ${s.files.length - 3} more`));
        }
      }
    });
    lines.push('');
  }
  
  lines.push(chalk.gray('  ─'.repeat(25)));
  lines.push('');
  
  return lines.join('\n');
}

function formatJson(result) {
  return JSON.stringify(result, null, 2);
}

function formatCompact(result) {
  const { summary } = result;
  const utilizationColor = getUtilizationColor(summary.utilization);
  
  return [
    `${chalk.cyan('ctxlens')} ${summary.model}`,
    `${formatNumber(summary.totalTokens)}/${formatNumber(summary.windowSize)} tokens`,
    `(${utilizationColor(formatPercent(summary.utilization))})`,
    `${summary.totalFiles} files`,
  ].join(' | ');
}

module.exports = { formatReport, formatJson, formatCompact };
