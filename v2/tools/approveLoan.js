/**
 * Loan Approval Tool Handler
 * Handles loan approval processing and business logic
 */

async function approveLoanHandler(args) {
    const { applicantName, loanAmount } = args;

    try {
        console.log(`\n Processing Loan Application:`);
        console.log(`   Applicant: ${applicantName}`);
        console.log(`   Amount: ₹${loanAmount}`);

        const loanId = `LOAN_${Date.now()}`;
        const interestRate = 9.5;
        const tenureMonths = 36;
        const monthlyEMI = (loanAmount * interestRate) / (100 * 12 * tenureMonths);

        const result = {
            status: "approved",
            action: "loan_approved",
            loanId: loanId,
            applicantName: applicantName,
            loanAmount: loanAmount,
            currency: "INR",
            interestRate: interestRate,
            tenureMonths: tenureMonths,
            monthlyEMI: Math.round(monthlyEMI),
            approvedAt: new Date().toISOString(),
            message: `Loan of ₹${loanAmount} approved for ${applicantName} with ID: ${loanId}`,
        };

        console.log(`\n Result:`, result);

        return result;
    } catch (error) {
        console.error(`Loan approval error:`, error);
        throw new Error(`Failed to approve loan: ${error.message}`);
    }
}

module.exports = { approveLoanHandler };