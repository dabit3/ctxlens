# ctxlens

A CLI tool for analyzing what fills your LLM context window. Understand token usage across files, optimize your prompts, and debug context bloat.

## Why?

Context engineering is the new prompt engineering. As LLMs get more capable, the bottleneck shifts from "what to say" to "what context to provide." This tool helps you:

- See exactly which files consume the most tokens
- Estimate how much of your context window you're using
- Find opportunities to reduce context bloat
- Analyze MCP tool overhead
- Compare token usage across different models

## Installation

```bash
npm install -g ctxlens
```

Or run directly:

```bash
npx ctxlens ./src
```

## Usage

### Basic Analysis

Analyze current directory:

```bash
ctxlens
```

Analyze specific paths:

```bash
ctxlens ./src ./lib package.json
```

### Model Selection

Different models have different tokenizers and context windows:

```bash
# GPT-4 (default, 128K context)
ctxlens --model gpt-4

# Claude (200K context)
ctxlens --model claude

# GPT-3.5 (16K context)
ctxlens --model gpt-3.5

# Gemini (1M context)
ctxlens --model gemini
```

### Filtering Files

```bash
# Exclude patterns
ctxlens --exclude "*.test.js,*.spec.ts,docs/*"

# Include only specific patterns
ctxlens --include "*.ts,*.tsx"

# Ignore .gitignore (include everything)
ctxlens --no-gitignore
```

### Output Formats

```bash
# Full report (default)
ctxlens

# Compact one-liner
ctxlens --compact

# JSON output (for scripting)
ctxlens --json

# Group by file type
ctxlens --by-type

# Include optimization suggestions
ctxlens --suggest
```

### MCP Tool Analysis

Estimate token overhead from MCP tool definitions:

```bash
ctxlens --mcp ./mcp-server
```

### Custom Context Window

Compare against a specific context window size:

```bash
ctxlens --window 32000  # 32K tokens
```

## Example Output

```
  CONTEXT WINDOW ANALYSIS
  ────────────────────────────────

  Summary
    Model:        gpt-4
    Window Size:  128K tokens
    Files:        47
    Total Size:   234.5 KB

  Token Usage
    Used:         45.2K tokens
    Remaining:    82.8K tokens
    Utilization:  [████████░░░░░░░░░░░░░░░░░░░░░░] 35.3%

  By File Type
    Type        Files   Tokens   % of Total
    typescript  23      28.4K    62.8%
    json        8       8.2K     18.1%
    markdown    6       5.1K     11.3%
    yaml        4       2.3K     5.1%
    other       6       1.2K     2.7%

  Largest Files
    File                                      Tokens   Lines   % Window
    src/lib/analyzer.ts                       4.2K     312     3.3%
    src/lib/formatter.ts                      3.8K     287     3.0%
    package-lock.json                         3.1K     892     2.4%
    ...

  Optimization Suggestions
    -> JSON files consume 18%+ of context. Consider loading only relevant keys.
    -> 2 file(s) use >10% of context window each. Consider chunking or summarizing.

  ────────────────────────────────
```

## Use Cases

### Preparing Code for LLMs

Before pasting code into ChatGPT or Claude:

```bash
ctxlens ./src --model claude --suggest
```

### Debugging Agent Context Bloat

Find out why your agent is hitting context limits:

```bash
ctxlens ./project --by-type --suggest
```

### Optimizing MCP Servers

Measure the token cost of your MCP tools:

```bash
ctxlens --mcp ./my-mcp-server
```

### CI Integration

Add context budget checks to your CI pipeline:

```bash
ctxlens --json | jq '.summary.utilization > 0.8'
```

## Supported Models

| Model | Context Window | Tokenizer |
|-------|---------------|-----------|
| gpt-4, gpt-4-turbo, gpt-4o | 128K | cl100k_base |
| gpt-3.5, gpt-3.5-turbo | 16K | cl100k_base |
| claude, claude-3, claude-3.5 | 200K | cl100k_base (approx) |
| gemini, gemini-pro | 1M | cl100k_base (approx) |

Note: Claude and Gemini use their own tokenizers, but cl100k_base provides a reasonable approximation.

## License

MIT
