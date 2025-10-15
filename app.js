import os from "os";
import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';

const networkInterfaces = os.networkInterfaces();
const ip = Object.values(networkInterfaces)
  .flat()
  .find((iface) => iface.family === "IPv4" && !iface.internal)?.address;



const app = express();

// Middleware
app.use(cors());
app.use(bodyParser.json());

// Mock database for demo
const transactions = new Map();

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'Server is running', 
    timestamp: new Date().toISOString(),
    message: 'UPI Payment Server API'
  });
});

// Payment verification endpoint
app.post('/api/verify-payment', async (req, res) => {
  try {
    const paymentData = req.body;
    console.log('Received payment data:', JSON.stringify(paymentData, null, 2));

    // Extract Google Pay response details
    const tezResponse = paymentData.details?.tezResponse;
    const signature = paymentData.details?.signature;

    if (!tezResponse) {
      return res.json({
        success: false,
        message: 'Invalid payment response - missing tezResponse'
      });
    }

    let tezData;
    try {
      tezData = JSON.parse(tezResponse);
    } catch (e) {
      return res.json({
        success: false,
        message: 'Invalid tezResponse format - not valid JSON'
      });
    }

    console.log('Parsed tezData:', tezData);

    // Check transaction status
    if (tezData.Status === 'SUCCESS') {
      // Verify signature for successful transactions
      if (signature) {
        const isValid = await verifySignature(tezResponse, signature);
        
        if (!isValid) {
          return res.json({
            success: false,
            message: 'Signature verification failed'
          });
        }
      }

      // Store transaction
      const transactionId = tezData.txnId || 'TXN_' + Date.now();
      transactions.set(transactionId, {
        ...tezData,
        verified: true,
        timestamp: new Date().toISOString()
      });

      return res.json({
        success: true,
        data: {
          transactionId: transactionId,
          amount: tezData.amount,
          status: tezData.Status,
          tezResponse: tezResponse,
          signature: signature,
          timestamp: new Date().toISOString()
        },
        message: 'Payment verified successfully'
      });
    } else {
      return res.json({
        success: false,
        message: `Payment failed with status: ${tezData.Status}`,
        status: tezData.Status
      });
    }

  } catch (error) {
    console.error('Verification error:', error);
    res.status(500).json({
      success: false,
      message: 'Internal server error: ' + error.message
    });
  }
});

// Signature verification endpoint
app.post('/api/verify-signature', async (req, res) => {
  try {
    const { message, signature } = req.body;
    
    console.log('Signature verification request received');
    
    // Mock verification - in production, implement actual ECDSA verification
    const isValid = await mockVerifySignature(message, signature);
    
    res.json({ 
      valid: isValid,
      message: isValid ? 'Signature is valid' : 'Signature is invalid'
    });
  } catch (error) {
    console.error('Signature verification error:', error);
    res.status(500).json({ 
      valid: false,
      error: error.message 
    });
  }
});

// Mock signature verification
async function mockVerifySignature(message, signature) {
  console.log('Mock signature verification for message:', message);
  console.log('Signature to verify:', signature);
  
  // For demo purposes, return true if signature exists
  return !!signature;
}

// Get transaction status
app.get('/api/transaction/:id', (req, res) => {
  const transaction = transactions.get(req.params.id);
  if (!transaction) {
    return res.status(404).json({ 
      error: 'Transaction not found',
      id: req.params.id
    });
  }
  res.json(transaction);
});

// Get all transactions (for testing)
app.get('/api/transactions', (req, res) => {
  const allTransactions = Array.from(transactions.entries()).map(([id, data]) => ({
    id,
    ...data
  }));
  res.json({
    count: allTransactions.length,
    transactions: allTransactions
  });
});

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({
    message: 'Server is working!',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || 'development'
  });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Server running: http://${ip}:${PORT}`);
});
