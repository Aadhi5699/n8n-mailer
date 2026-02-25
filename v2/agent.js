const { query, tool, createSdkMcpServer } = require("@anthropic-ai/claude-agent-sdk");
const { z } = require("zod");
const { onboardMerchantHandler } = require("./tools/onboarding");
const { approveLoanHandler } = require("./tools/approveLoan");
const { readGuidelinesHandler } = require("./tools/guidelines");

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

const readGuidelinesSchema = z.object({
    processType: z.enum(["onboarding", "loan_approval"]).describe("The type of process guidelines to retrieve"),
});

// ============================================================================
// 2. DEFINE CUSTOM MCP TOOLS WITH ZOD
// ============================================================================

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
    tools: [onboardMerchantTool, approveLoanTool, readGuidelinesTool],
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
4. Only call 'onboard_merchant' or 'approve_loan' if the criteria in the guidelines are met.
5. If the guidelines specify a limit (like a maximum loan amount) or a validation rule that isn't met, explain that to the user instead of calling the execution tool.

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