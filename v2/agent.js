const { query, tool, createSdkMcpServer } = require("@anthropic-ai/claude-agent-sdk");
const { z } = require("zod");
const { onboardMerchantHandler } = require("./tools/onboarding");
const { approveLoanHandler } = require("./tools/approveLoan");
const { readGuidelinesHandler } = require("./tools/guidelines");
const { rejectLoanHandler } = require("./tools/rejectLoan");

// ============================================================================
// 1. DEFINE ZOD SCHEMAS
// ============================================================================

const onboardMerchantSchema = z.object({
    merchantName: z.string().describe("Full name of the merchant"),
    gstNumber: z.string().describe("GST registration number of the merchant"),
});

const approveLoanSchema = z.object({
    applicantName: z.string().describe("Full name of the loan applicant"),
    loanAmount: z.number().describe("Loan amount requested in rupees"),
});

const rejectLoanSchema = z.object({
    applicantName: z.string().describe("Full name of the loan applicant"),
    loanAmount: z.number().describe("Requested loan amount"),
    reason: z.string().describe("Detailed reason for the rejection/escalation"),
    applicantEmail: z.string().describe("The email address of the applicant"),
});

const readGuidelinesSchema = z.object({
    processType: z.enum(["onboarding", "loan_approval"]).describe("The type of process guidelines to retrieve"),
});

// ============================================================================
// 2. DEFINE CUSTOM MCP TOOLS WITH ZOD
// ============================================================================

const rejectLoanTool = tool(
    "reject_loan",
    "Reject a loan and notify the manager via n8n integration",
    rejectLoanSchema,
    async (args) => {
        try {
            console.log("Tool Execution: reject_loan");
            const result = await rejectLoanHandler(args);
            return {
                content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
            };
        } catch (error) {
            console.error("Error in reject_loan tool:", error.message);
            return {
                content: [{ type: "text", text: JSON.stringify({ status: "error", message: error.message }, null, 2) }],
            };
        }
    }
);

const readGuidelinesTool = tool(
    "read_guidelines",
    "Read the standard operating procedures and business rules for onboarding or loan approvals",
    readGuidelinesSchema,
    async (args) => {
        try {
            console.log("Tool Execution: read_guidelines");
            console.log(`   - Process: ${args.processType}`);

            const result = await readGuidelinesHandler(args);

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(result, null, 2),
                    },
                ],
            };
        } catch (error) {
            console.error("Error in read_guidelines tool:", error.message);
            return {
                content: [{ type: "text", text: JSON.stringify({ status: "error", message: error.message }, null, 2) }],
            };
        }
    }
);

const onboardMerchantTool = tool(
    "onboard_merchant",
    "Onboard a new merchant with GST number and merchant name",
    onboardMerchantSchema,
    async (args) => {
        try {
            console.log("Tool Execution: onboard_merchant");
            console.log(`   - Merchant: ${args.merchantName}`);
            console.log(`   - GST: ${args.gstNumber}`);

            const result = await onboardMerchantHandler(args);

            console.log("Tool returned successfully:", result);

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(result, null, 2),
                    },
                ],
            };
        } catch (error) {
            console.error("Error in onboard_merchant tool:", error.message);

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            status: "error",
                            message: error.message,
                            action: "merchant_onboarding_failed"
                        }, null, 2),
                    },
                ],
            };
        }
    }
);

const approveLoanTool = tool(
    "approve_loan",
    "Approve a loan for an applicant with specified amount",
    approveLoanSchema,
    async (args) => {
        try {
            console.log("Tool Execution: approve_loan");
            console.log(`   - Applicant: ${args.applicantName}`);
            console.log(`   - Amount: ₹${args.loanAmount}`);

            const result = await approveLoanHandler(args);

            console.log("Tool returned successfully:", result);

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify(result, null, 2),
                    },
                ],
            };
        } catch (error) {
            console.error("Error in approve_loan tool:", error.message);

            return {
                content: [
                    {
                        type: "text",
                        text: JSON.stringify({
                            status: "error",
                            message: error.message,
                            action: "loan_approval_failed"
                        }, null, 2),
                    },
                ],
            };
        }
    }
);

// ============================================================================
// 3. CREATE MCP SERVER WITH TOOLS
// ============================================================================

const emailProcessingServer = createSdkMcpServer({
    name: "email-processing",
    version: "1.0.0",
    tools: [onboardMerchantTool, approveLoanTool, readGuidelinesTool, rejectLoanTool],
});

// ============================================================================
// 4. PROCESS EMAIL WITH AGENT SDK
// ============================================================================

async function processEmailWithAgent(emailData) {
    const { from, subject, body } = emailData;

    const systemPrompt = `You are an intelligent email processing agent. Your job is to read incoming emails and determine what action to take based on our corporate guidelines.

STRATEGY:
1. First, identify if the email relates to MERCHANT ONBOARDING or LOAN APPROVAL.
2. ALWAYS call the 'read_guidelines' tool for the relevant process to understand the current business rules, validation steps, and limits.
3. Follow the instructions in the retrieved guidelines EXACTLY.
4. Call the execution tools ('onboard_merchant', 'approve_loan', or 'reject_loan') ONLY as specified in those guidelines.
5. If the guidelines mention calling a specific tool for "Manual Review" or "Rejection" (like 'reject_loan'), you MUST call that tool with the extracted data. DO NOT just reply with text; the tool call is required to trigger the next step in our workflow.

Be precise and strictly follow the fetched SOPs.`;

    const emailContent = `
EMAIL DETAILS:
From: ${from}
Subject: ${subject}
Body:
${body}
  `;

    console.log(`\n${"=".repeat(60)}`);
    console.log(`PROCESSING EMAIL`);
    console.log(`${"=".repeat(60)}`);
    console.log(`From: ${from}`);
    console.log(`Subject: ${subject}\n`);

    let agentResponse = "";
    let toolsCalled = [];

    try {
        for await (const message of query({
            prompt: emailContent,
            options: {
                mcpServers: {
                    "email-processing": emailProcessingServer,
                },
                allowedTools: [
                    "mcp__email-processing__onboard_merchant",
                    "mcp__email-processing__approve_loan",
                    "mcp__email-processing__read_guidelines",
                    "mcp__email-processing__reject_loan",
                ],
                permissionMode: "bypassPermissions",
                maxTurns: 5,
                systemPrompt: systemPrompt,
                model: "opus",
            },
        })) {
            if (message.type === "assistant" && message.content) {
                for (const block of message.content) {
                    if (block.type === "text") {
                        console.log("Agent:", block.text);
                        agentResponse = block.text;
                    } else if (block.type === "tool_use") {
                        console.log(`Calling tool: ${block.name}`);
                        console.log(`Input:`, JSON.stringify(block.input, null, 2));
                        toolsCalled.push({
                            name: block.name,
                            input: block.input,
                        });
                    }
                }
            } else if (message.type === "tool_result") {
                console.log("Tool result:", message.content);
            } else if (message.type === "result") {
                console.log("Final Result:", message.result);
            }
        }

        console.log(`${"=".repeat(60)}\n`);

        return {
            success: true,
            from,
            subject,
            agentResponse,
            toolsCalled,
            timestamp: new Date().toISOString(),
        };
    } catch (error) {
        console.error("Error processing email:", error.message);
        console.error("Stack:", error.stack);
        console.log(`${"=".repeat(60)}\n`);

        return {
            success: false,
            from,
            subject,
            error: error.message,
            timestamp: new Date().toISOString(),
        };
    }
}

module.exports = { processEmailWithAgent };