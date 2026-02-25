const axios = require('axios');

/**
 * Reject Loan Tool Handler
 * Sends rejection data to an n8n webhook for further processing (like sending an email via Mailgun)
 */
async function rejectLoanHandler(args) {
    const { applicantName, loanAmount, reason, applicantEmail } = args;

    const webhookUrl = process.env.N8N_REJECTION_WEBHOOK_URL;

    try {
        console.log(`\n LOAN REJECTED:`);
        console.log(`   Applicant: ${applicantName}`);
        console.log(`   Amount: ₹${loanAmount}`);
        console.log(`   Reason: ${reason}`);

        const payload = {
            status: "rejected",
            type: "loan_rejection",
            applicantName,
            loanAmount,
            reason,
            applicantEmail,
            managerEmail: "aadhi5699@gmail.com",
            timestamp: new Date().toISOString()
        };

        if (webhookUrl) {
            console.log(`   Sending data to n8n: ${webhookUrl}`);
            await axios.post(webhookUrl, payload);
        } else {
            console.log(`N8N_REJECTION_WEBHOOK_URL not set. Logging payload instead:`, JSON.stringify(payload));
        }

        return {
            status: "success",
            message: `Loan rejection processed for ${applicantName}. Escalated to manager at aadhi5699@gmail.com`,
            escalationReason: reason
        };
    } catch (error) {
        console.error(`Rejection handler error:`, error.message);
        throw new Error(`Failed to process rejection: ${error.message}`);
    }
}

module.exports = { rejectLoanHandler };
