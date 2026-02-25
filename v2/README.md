# Email Processing System with Claude Agent SDK

Automatically process merchant onboarding and loan approvals from emails using Claude Agent.

## What It Does

- Receives emails via Mailgun webhook
- Analyzes content with Claude Agent SDK
- Automatically onboards merchants
- Automatically approves loans
- Integrates with N8N workflow automation

## How It Works

```
Email → Mailgun → N8N → Your Server → Claude Agent → Tools
```

## Dependencies

### Required Accounts
- Anthropic API (https://console.anthropic.com)
- Mailgun (https://mailgun.com)
- N8N (https://n8n.io)
- ngrok (https://ngrok.com)

### Required Software
- Node.js 16+
- npm

### NPM Packages
```bash
npm install @anthropic-ai/claude-agent-sdk dotenv express axios zod
```

## Quick Setup

1. **Backend:**
   ```bash
   npm install
   node server.js
   ```

2. **Expose Server:**
   ```bash
   ngrok http 3000
   ```

3. **N8N Workflow:**
   - Import `Email- Classification.json`
   - **Publish** workflow (click Save)
   - **Activate** workflow (toggle on)
   - Update HTTP Request URL to ngrok URL

4. **Send Email Test:**
   - To: `anything@sandbox...mailgun.org`
   - Subject: `New Merchant Registration - TestStore`
   - Body: Include merchant name and GST number

## Files

- `server.js` - Express server with rate limiter
- `agent.js` - Claude Agent SDK integration
- `tools/onboarding.js` - Merchant handler
- `tools/approveLoan.js` - Loan handler
- `Email- Classification.json` - N8N workflow
- `.env.example` - Configuration template

## Tech Stack

- Node.js + Express
- Claude Agent SDK
- Mailgun
- N8N
- ngrok