const fs = require('fs');
const path = require('path');
const { glob } = require('glob');
const { encoding_for_model } = require('tiktoken');

// Model context window sizes
const CONTEXT_WINDOWS = {
  'gpt-4': 128000,
  'gpt-4-turbo': 128000,
  'gpt-4o': 128000,
  'gpt-3.5': 16385,
  'gpt-3.5-turbo': 16385,
  'claude': 200000,
  'claude-3': 200000,
  'claude-3.5': 200000,
  'gemini': 1000000,
  'gemini-pro': 1000000,
};

// Binary/unreadable extensions to skip
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.svg',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.zip', '.tar', '.gz', '.rar', '.7z',
  '.exe', '.dll', '.so', '.dylib',
  '.mp3', '.mp4', '.wav', '.avi', '.mov', '.mkv',
  '.woff', '.woff2', '.ttf', '.eot', '.otf',
  '.pyc', '.pyo', '.class', '.o', '.a',
  '.sqlite', '.db', '.sqlite3',
  '.lock', '.lockb',
]);

// Directories to always skip
const SKIP_DIRS = new Set([
  'node_modules', '.git', '.svn', '.hg', '__pycache__',
  '.venv', 'venv', 'env', '.env',
  'dist', 'build', 'out', '.next', '.nuxt',
  'coverage', '.nyc_output', '.pytest_cache',
  '.idea', '.vscode',
]);

function getEncoder(model) {
  try {
    // Map to tiktoken model names
    const modelMap = {
      'gpt-4': 'gpt-4',
      'gpt-4-turbo': 'gpt-4',
      'gpt-4o': 'gpt-4o',
      'gpt-3.5': 'gpt-3.5-turbo',
      'gpt-3.5-turbo': 'gpt-3.5-turbo',
      'claude': 'gpt-4', // Claude uses similar tokenization
      'claude-3': 'gpt-4',
      'claude-3.5': 'gpt-4',
      'gemini': 'gpt-4',
      'gemini-pro': 'gpt-4',
    };
    return encoding_for_model(modelMap[model] || 'gpt-4');
  } catch (e) {
    // Fallback to cl100k_base
    return encoding_for_model('gpt-4');
  }
}

function countTokens(text, encoder) {
  try {
    const tokens = encoder.encode(text);
    return tokens.length;
  } catch (e) {
    // Rough estimate: ~4 chars per token
    return Math.ceil(text.length / 4);
  }
}

function getFileType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const basename = path.basename(filePath).toLowerCase();
  
  // Special files
  if (basename === 'package.json') return 'package.json';
  if (basename === 'tsconfig.json') return 'config';
  if (basename.includes('config')) return 'config';
  if (basename.startsWith('.')) return 'dotfile';
  if (basename === 'readme.md' || basename === 'readme') return 'readme';
  if (basename === 'license' || basename === 'license.md') return 'license';
  
  // By extension
  const typeMap = {
    '.js': 'javascript',
    '.ts': 'typescript',
    '.tsx': 'typescript',
    '.jsx': 'javascript',
    '.py': 'python',
    '.go': 'go',
    '.rs': 'rust',
    '.rb': 'ruby',
    '.java': 'java',
    '.c': 'c/c++',
    '.cpp': 'c/c++',
    '.h': 'c/c++',
    '.hpp': 'c/c++',
    '.cs': 'c#',
    '.php': 'php',
    '.swift': 'swift',
    '.kt': 'kotlin',
    '.scala': 'scala',
    '.md': 'markdown',
    '.txt': 'text',
    '.json': 'json',
    '.yaml': 'yaml',
    '.yml': 'yaml',
    '.toml': 'toml',
    '.xml': 'xml',
    '.html': 'html',
    '.css': 'css',
    '.scss': 'css',
    '.less': 'css',
    '.sql': 'sql',
    '.sh': 'shell',
    '.bash': 'shell',
    '.zsh': 'shell',
    '.fish': 'shell',
    '.ps1': 'powershell',
    '.dockerfile': 'docker',
    '.env': 'env',
    '.gitignore': 'gitignore',
  };
  
  return typeMap[ext] || 'other';
}

function shouldSkipFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return BINARY_EXTENSIONS.has(ext);
}

function loadGitignore(basePath) {
  const gitignorePath = path.join(basePath, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    return content
      .split('\n')
      .map(line => line.trim())
      .filter(line => line && !line.startsWith('#'));
  }
  return [];
}

async function getAllFiles(paths, options) {
  const files = [];
  const { excludePatterns, includePatterns, respectGitignore } = options;
  
  for (const inputPath of paths) {
    const resolvedPath = path.resolve(inputPath);
    const stat = fs.statSync(resolvedPath);
    
    if (stat.isFile()) {
      files.push(resolvedPath);
    } else if (stat.isDirectory()) {
      // Get gitignore patterns
      const gitignorePatterns = respectGitignore ? loadGitignore(resolvedPath) : [];
      
      // Build ignore patterns
      const ignore = [
        ...Array.from(SKIP_DIRS).map(d => `**/${d}/**`),
        ...excludePatterns,
        ...gitignorePatterns,
      ];
      
      // Find files
      const pattern = includePatterns.length > 0 
        ? includePatterns.map(p => path.join(resolvedPath, '**', p))
        : [path.join(resolvedPath, '**/*')];
      
      const found = await glob(pattern, {
        ignore,
        nodir: true,
        absolute: true,
      });
      
      files.push(...found);
    }
  }
  
  return files.filter(f => !shouldSkipFile(f));
}

function generateSuggestions(files, windowSize, totalTokens) {
  const suggestions = [];
  const utilization = totalTokens / windowSize;
  
  // Sort by tokens descending
  const sorted = [...files].sort((a, b) => b.tokens - a.tokens);
  const topHeavy = sorted.slice(0, 5);
  
  if (utilization > 0.8) {
    suggestions.push({
      type: 'warning',
      message: `Context utilization is ${(utilization * 100).toFixed(1)}% - you're close to the limit`,
    });
  }
  
  if (utilization > 1) {
    suggestions.push({
      type: 'error',
      message: `Content exceeds context window by ${((utilization - 1) * 100).toFixed(1)}%`,
    });
  }
  
  // Large files
  const largeFiles = files.filter(f => f.tokens > windowSize * 0.1);
  if (largeFiles.length > 0) {
    suggestions.push({
      type: 'tip',
      message: `${largeFiles.length} file(s) use >10% of context window each. Consider chunking or summarizing.`,
      files: largeFiles.map(f => f.path),
    });
  }
  
  // Type-based suggestions
  const byType = {};
  files.forEach(f => {
    byType[f.type] = (byType[f.type] || 0) + f.tokens;
  });
  
  if (byType['json'] && byType['json'] > windowSize * 0.2) {
    suggestions.push({
      type: 'tip',
      message: 'JSON files consume 20%+ of context. Consider loading only relevant keys.',
    });
  }
  
  if (byType['markdown'] && byType['markdown'] > windowSize * 0.15) {
    suggestions.push({
      type: 'tip',
      message: 'Documentation (markdown) is taking significant context. Consider summarizing.',
    });
  }
  
  // Redundant content detection
  const duplicateTypes = Object.entries(byType)
    .filter(([_, tokens]) => tokens > windowSize * 0.05)
    .map(([type]) => type);
  
  if (duplicateTypes.includes('config') && files.filter(f => f.type === 'config').length > 3) {
    suggestions.push({
      type: 'tip',
      message: 'Multiple config files detected. Consider consolidating for LLM context.',
    });
  }
  
  return suggestions;
}

function analyzeMCP(files) {
  // Look for MCP tool definitions
  const mcpFiles = files.filter(f => 
    f.path.includes('mcp') || 
    f.content?.includes('"tools"') ||
    f.content?.includes('"inputSchema"')
  );
  
  // Estimate MCP overhead
  // Typical MCP tool adds ~200-500 tokens for schema
  const toolPatterns = /"name":\s*"[^"]+"/g;
  let estimatedTools = 0;
  
  mcpFiles.forEach(f => {
    if (f.content) {
      const matches = f.content.match(toolPatterns);
      if (matches) estimatedTools += matches.length;
    }
  });
  
  return {
    mcpFiles: mcpFiles.length,
    estimatedTools,
    estimatedOverhead: estimatedTools * 350, // ~350 tokens per tool average
  };
}

async function analyzeContext(paths, options) {
  const {
    model = 'gpt-4',
    windowSize = CONTEXT_WINDOWS[model] || 128000,
    topN = 20,
    byType = false,
    suggest = false,
    mcp = false,
  } = options;

  const encoder = getEncoder(model);
  const allFiles = await getAllFiles(paths, options);
  
  const fileResults = [];
  let totalTokens = 0;
  let totalBytes = 0;
  let totalFiles = 0;
  
  for (const filePath of allFiles) {
    try {
      const stat = fs.statSync(filePath);
      const content = fs.readFileSync(filePath, 'utf-8');
      const tokens = countTokens(content, encoder);
      const type = getFileType(filePath);
      
      fileResults.push({
        path: filePath,
        relativePath: path.relative(process.cwd(), filePath),
        tokens,
        bytes: stat.size,
        lines: content.split('\n').length,
        type,
        content: mcp ? content : undefined,
      });
      
      totalTokens += tokens;
      totalBytes += stat.size;
      totalFiles++;
    } catch (e) {
      // Skip files that can't be read
    }
  }
  
  // Sort by tokens descending
  fileResults.sort((a, b) => b.tokens - a.tokens);
  
  // Group by type if requested
  let typeBreakdown = null;
  if (byType) {
    typeBreakdown = {};
    fileResults.forEach(f => {
      if (!typeBreakdown[f.type]) {
        typeBreakdown[f.type] = { tokens: 0, files: 0, bytes: 0 };
      }
      typeBreakdown[f.type].tokens += f.tokens;
      typeBreakdown[f.type].files++;
      typeBreakdown[f.type].bytes += f.bytes;
    });
  }
  
  // Generate suggestions
  let suggestions = null;
  if (suggest) {
    suggestions = generateSuggestions(fileResults, windowSize, totalTokens);
  }
  
  // MCP analysis
  let mcpAnalysis = null;
  if (mcp) {
    mcpAnalysis = analyzeMCP(fileResults);
  }
  
  // Clean up content from results (don't need it in output)
  fileResults.forEach(f => delete f.content);
  
  encoder.free();
  
  return {
    summary: {
      model,
      windowSize,
      totalTokens,
      totalBytes,
      totalFiles,
      utilization: totalTokens / windowSize,
      remaining: windowSize - totalTokens,
    },
    topFiles: fileResults.slice(0, topN),
    allFiles: fileResults,
    typeBreakdown,
    suggestions,
    mcpAnalysis,
  };
}

module.exports = { analyzeContext, CONTEXT_WINDOWS };
