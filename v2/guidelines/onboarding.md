# Merchant Onboarding Guidelines
- **Required Data**: Merchant Name, GST Number.
- **Validation**: GST must be a 15-character alphanumeric string.
- **Process**:
  1. Verify if both Name and GST are present in the email.
  2. If data is complete, call the `onboard_merchant` tool.
  3. If data is missing or GST looks invalid, reply to the user asking for specific missing details.
