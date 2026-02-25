# Loan Approval Guidelines
- **Required Data**: Applicant Name, Requested Loan Amount (in INR).
- **Policy Limits**:
  - Minimum Auto-Approval: ₹10,000.
  - Maximum Auto-Approval: ₹1,00,00,000 (1 Crore).
- **Process**:
  1. Extract Name, Amount, and the Sender's Email Address.
  2. If Amount < 10,000:
     - DO NOT call `approve_loan`.
     - Call `reject_loan` with reason "Amount below ₹10,000 threshold".
     - Inform the user that their request is too small for automated processing and has been sent for review.
  3. If Amount > 100,00,000:
     - DO NOT call `approve_loan`.
     - Call `reject_loan` with reason "Amount exceeds ₹1 Crore auto-approval limit".
     - Inform the user that high-value loans require manual managerial review.
  4. If Amount is between 10,000 and 100,00,000, call the `approve_loan` tool.
  5. If data is missing (like amount), ask the user for clarification.
