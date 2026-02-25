# Loan Approval Guidelines
- **Required Data**: Applicant Name, Requested Loan Amount (in INR).
- **Policy Limits**:
  - Maximum Auto-Approval: ₹1,00,00,000 (1 Crore).
  - Anything above ₹1 Crore MUST be referred to "Manual Managerial Review".
- **Process**:
  1. Extract Name and Amount.
  2. If Amount > 10,000,000, do NOT call the tool. Instead, respond that the amount exceeds auto-approval limits and is sent for manual review.
  3. If Amount <= 10,000,000, call the `approve_loan` tool.
  4. If amount is missing, ask the user to specify the required loan amount.
