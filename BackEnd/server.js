const express = require('express');
const cors = require('cors');
const axios = require('axios');
const app = express();

app.use(cors());
app.use(express.json());

// Public Tokenized Sandbox Credentials
const BKASH_CONFIG = {
    app_key: '4f6o0cjiki2rfm34kfdadl1eqq',
    app_secret: '2is7hdktrekvrbljjh44ll3d9l1dtjo4pasmjvs5vl5qr3fug4b',
    username: 'sandboxTokenizedUser02',
    password: 'sandboxTokenizedUser02@12345',
    baseURL: 'https://tokenized.sandbox.bka.sh/v1.2.0-beta', // Correct tokenized base URL
};

// Helper function to get the authentication token from bKash
async function getBkashToken() {
    const response = await axios.post(`${BKASH_CONFIG.baseURL}/tokenized/checkout/token/grant`, {
        app_key: BKASH_CONFIG.app_key,
        app_secret: BKASH_CONFIG.app_secret,
    }, {
        headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
            username: BKASH_CONFIG.username,
            password: BKASH_CONFIG.password,
        }
    });
    return response.data.id_token;
}

// Route 1: Create Payment (With Debug Logging)
app.post('/api/bkash/create-payment', async (req, res) => {
    try {
        const token = await getBkashToken();
        const uniqueInvoice = "INV" + Date.now();
        
        console.log("🔑 Step 1: Token generated successfully!");

        const { data } = await axios.post(`${BKASH_CONFIG.baseURL}/tokenized/checkout/create`, {
            amount: "100.00",
            currency: "BDT",
            intent: "sale",
            merchantInvoiceNumber: uniqueInvoice,
            callbackURL: "http://localhost:5000/api/bkash/callback",
            mode: "0011",               
            payerReference: uniqueInvoice 
        }, {
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': token, 
                'X-APP-Key': BKASH_CONFIG.app_key
            }
        });

        // 👇 THIS WILL SHOW US EXACTLY WHAT IS WRONG 👇
        console.log("📦 Step 2: bKash Raw Response Data:", data);

        // If bKash returned an error code instead of a successful checkout link
        if (data.statusCode && data.statusCode !== "0000") {
            console.log(`❌ bKash Rejected Request: ${data.statusMessage} (${data.statusCode})`);
            return res.status(400).json({ error: data.statusMessage });
        }

        // Send the bKash checkout URL back to React
        res.json({ bkashURL: data.bkashURL });
    } catch (error) {
        console.error("Create Payment Error details:", error.response?.data || error.message);
        res.status(500).json({ error: "Failed to create payment" });
    }
});

// Route 2: Callback (bKash redirects here after user enters PIN)
app.get('/api/bkash/callback', async (req, res) => {
    const { paymentID, status } = req.query;

    if (status !== 'success') {
        return res.redirect(`http://localhost:3000/fail?code=cancelled`);
    }

    try {
        const token = await getBkashToken();
        
        // Execute the payment to finalize it
        const { data } = await axios.post(`${BKASH_CONFIG.baseURL}/tokenized/checkout/execute`, {
            paymentID: paymentID
        }, {
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'application/json',
                'Authorization': token, // Raw token
                'X-APP-Key': BKASH_CONFIG.app_key
            }
        });

        if (data.statusCode === "0000") {
            return res.redirect('http://localhost:3000/success');
        } else {
            return res.redirect(`http://localhost:3000/fail?code=${data.statusCode}`);
        }
    } catch (error) {
        console.error("Execute Error details:", error.response?.data || error.message);
        return res.redirect('http://localhost:3000/fail?code=500');
    }
});

// Server listener
const PORT = 5000;
app.listen(PORT, () => {
    console.log(`=================================`);
    console.log(`🚀 Backend running on port ${PORT}`);
    console.log(`=================================`);
});