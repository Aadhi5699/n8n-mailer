const fs = require('fs').promises;
const path = require('path');

/**
 * Guidelines Tool Handler
 * Reads process documentation from the guidelines folder
 */
async function readGuidelinesHandler(args) {
    const { processType } = args;

    // Map process types to filenames
    const fileMap = {
        'onboarding': 'onboarding.md',
        'loan_approval': 'loan_approval.md'
    };

    const fileName = fileMap[processType];
    if (!fileName) {
        throw new Error(`Unknown process type: ${processType}. Available: onboarding, loan_approval`);
    }

    const filePath = path.join(__dirname, '..', 'guidelines', fileName);

    try {
        const content = await fs.readFile(filePath, 'utf8');
        return {
            process: processType,
            guidelines: content,
            timestamp: new Date().toISOString()
        };
    } catch (error) {
        console.error(`Error reading guidelines for ${processType}:`, error);
        throw new Error(`Could not read guidelines for ${processType}. Make sure the file exists.`);
    }
}

module.exports = { readGuidelinesHandler };
