const express = require("express");
const dotenv = require("dotenv");
const { processEmailWithAgent } = require("./agent");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// ============================================================================
// RATE LIMITER - Queue-based approach
// ============================================================================

class EmailQueue {
    constructor(maxConcurrent = 1, maxQueueSize = 50) {
        this.maxConcurrent = maxConcurrent;  // How many emails to process simultaneously
        this.maxQueueSize = maxQueueSize;    // Maximum queue size
        this.queue = [];
        this.processing = 0;
        this.processed = 0;
        this.failed = 0;
    }

    async add(emailData) {
        // Check queue size
        if (this.queue.length >= this.maxQueueSize) {
            throw new Error(`Queue is full. Max size: ${this.maxQueueSize}`);
        }

        return new Promise((resolve, reject) => {
            this.queue.push({ emailData, resolve, reject });
            console.log(`📥 Email queued. Queue size: ${this.queue.length}/${this.maxQueueSize}`);
            this.process();
        });
    }

    async process() {
        // Don't process if we've hit max concurrent
        if (this.processing >= this.maxConcurrent || this.queue.length === 0) {
            return;
        }

        this.processing++;
        const { emailData, resolve, reject } = this.queue.shift();

        try {
            console.log(`⏳ Processing email. Active: ${this.processing}, Queued: ${this.queue.length}`);
            const result = await processEmailWithAgent(emailData);
            this.processed++;
            resolve(result);
        } catch (error) {
            this.failed++;
            console.error(`❌ Email processing failed:`, error.message);
            reject(error);
        } finally {
            this.processing--;
            console.log(`✅ Email completed. Queue remaining: ${this.queue.length}`);
            this.process(); // Process next in queue
        }
    }

    getStats() {
        return {
            processing: this.processing,
            queued: this.queue.length,
            processed: this.processed,
            failed: this.failed,
            totalHandled: this.processed + this.failed,
        };
    }
}

// Initialize queue: 1 concurrent, 50 max queue size
const emailQueue = new EmailQueue(1, 50);

// ============================================================================
// MIDDLEWARE
// ============================================================================

app.use(express.json());

// ============================================================================
// ENDPOINTS
// ============================================================================

// Health check endpoint
app.get("/health", (req, res) => {
    const stats = emailQueue.getStats();
    res.json({
        status: "ok",
        service: "N8N Email Processor with Rate Limiting",
        timestamp: new Date().toISOString(),
        queue: {
            processing: stats.processing,
            queued: stats.queued,
            processed: stats.processed,
            failed: stats.failed,
            totalHandled: stats.totalHandled,
        },
        rateLimit: {
            maxConcurrent: emailQueue.maxConcurrent,
            maxQueueSize: emailQueue.maxQueueSize,
        },
    });
});

// Main email processing endpoint (from N8N via Mailgun)
app.post("/api/process-email", async (req, res) => {
    try {
        const { from, subject, body } = req.body;

        // Validate required fields
        if (!from || !subject || !body) {
            return res.status(400).json({
                success: false,
                error: "Missing required fields: from, subject, body",
            });
        }

        console.log(`\n[${new Date().toISOString()}] 📧 Email received from: ${from}`);
        console.log(`Subject: ${subject}`);

        // Add to queue with rate limiting
        try {
            const result = await emailQueue.add({ from, subject, body });

            res.json({
                success: true,
                message: "Email processed successfully",
                timestamp: new Date().toISOString(),
                email: {
                    from,
                    subject,
                },
                agentResult: result,
            });
        } catch (queueError) {
            // Queue error (queue full, etc)
            return res.status(429).json({
                success: false,
                error: queueError.message,
                timestamp: new Date().toISOString(),
                queue: emailQueue.getStats(),
            });
        }
    } catch (error) {
        console.error("❌ Error processing email:", error);

        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
            timestamp: new Date().toISOString(),
        });
    }
});

// Webhook endpoint for N8N POST requests
app.post("/webhook/mailgun", async (req, res) => {
    try {
        const { from, subject, "body-plain": body } = req.body;

        if (!from || !subject || !body) {
            return res.status(400).json({
                success: false,
                error: "Invalid Mailgun webhook format",
            });
        }

        console.log(`\n[${new Date().toISOString()}] 📧 Webhook: Email received from: ${from}`);

        // Add to queue with rate limiting
        try {
            const result = await emailQueue.add({
                from: typeof from === 'object' ? from.address : from,
                subject,
                body
            });

            res.json({
                success: true,
                message: "Email processed successfully",
                timestamp: new Date().toISOString(),
                agentResult: result,
            });
        } catch (queueError) {
            return res.status(429).json({
                success: false,
                error: queueError.message,
                queue: emailQueue.getStats(),
            });
        }
    } catch (error) {
        console.error("❌ Webhook Error:", error);
        res.status(500).json({
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

// Queue status endpoint
app.get("/api/queue-status", (req, res) => {
    const stats = emailQueue.getStats();
    res.json({
        success: true,
        timestamp: new Date().toISOString(),
        queue: stats,
        rateLimit: {
            maxConcurrent: emailQueue.maxConcurrent,
            maxQueueSize: emailQueue.maxQueueSize,
        },
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: "Endpoint not found",
        availableEndpoints: [
            "POST /api/process-email",
            "POST /webhook/mailgun",
            "GET /health",
            "GET /api/queue-status",
        ],
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error("🔴 Unhandled error:", err);
    res.status(500).json({
        success: false,
        error: "Internal server error",
        message: err.message,
        timestamp: new Date().toISOString(),
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`\n${"=".repeat(60)}`);
    console.log(`🚀 Email Processing Server with RATE LIMITING`);
    console.log(`Port: http://localhost:${PORT}`);
    console.log(`Max Concurrent: ${emailQueue.maxConcurrent} email(s) at a time`);
    console.log(`Max Queue Size: ${emailQueue.maxQueueSize} emails`);
    console.log(`${"=".repeat(60)}`);
    console.log(`\n📊 Monitoring URLs:`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log(`   Queue Status: http://localhost:${PORT}/api/queue-status`);
    console.log(`\n📨 Processing Endpoints:`);
    console.log(`   POST http://localhost:${PORT}/api/process-email`);
    console.log(`   POST http://localhost:${PORT}/webhook/mailgun`);
    console.log(`\n📌 Expose with ngrok:`);
    console.log(`   ngrok http ${PORT}`);
    console.log(`\n${"=".repeat(60)}\n`);
});

module.exports = app;