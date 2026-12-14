import prisma from "../../config/database.js";
import crypto from "crypto";

export async function createRazorpayOrder(req, res) {
  try {
    let Razorpay;
    try {
      // Dynamic import so the server doesn't crash if npm install wasn't run yet
      const rzpModule = await import("razorpay");
      Razorpay = rzpModule.default || rzpModule;
    } catch (e) {
      return res.status(500).json({ 
        success: false, 
        message: "Razorpay SDK not installed. Please run 'npm install razorpay' in your terminal." 
      });
    }

    const key_id = process.env.RAZORPAY_KEY_ID;
    const key_secret = process.env.RAZORPAY_KEY_SECRET;
    if (!key_id || !key_secret) {
      return res.status(500).json({
        success: false,
        message: "Razorpay credentials are not configured on the server.",
      });
    }

    const instance = new Razorpay({
      key_id,
      key_secret,
    });

    const options = {
      amount: 11499 * 100, // 11,499 INR in paise
      currency: "INR",
      receipt: "receipt_" + Date.now(),
    };

    const order = await instance.orders.create(options);

    return res.status(200).json({
      success: true,
      order,
      key_id, // send public key to frontend
    });
  } catch (error) {
    console.error("Error creating order:", error);
    const errorMessage = error?.error?.description || error?.description || error?.message || "Failed to create Razorpay order";
    return res.status(500).json({ success: false, message: errorMessage });
  }
}

export async function processLicensePayment(req, res) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

    // Signature Verification
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Missing Razorpay payment parameters." });
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return res.status(500).json({
        success: false,
        message: "Razorpay verification secret is not configured.",
      });
    }
    const body = razorpay_order_id + "|" + razorpay_payment_id;
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(body.toString())
      .digest("hex");

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Invalid payment signature. Payment verification failed." });
    }

    // Payment is verified! Unlock the demo.
    let demo = await prisma.demoStatus.findFirst({});
    if (demo) {
      await prisma.demoStatus.update({
        where: { id: demo.id },
        data: { isDemo: false }
      });
    }

    return res.status(200).json({
      success: true,
      message: "Payment successful. License activated for this PC.",
    });
  } catch (error) {
    console.error("Error processing payment:", error);
    const errorMessage = error?.error?.description || error?.description || error?.message || "Internal server error during payment processing";
    return res.status(500).json({
      success: false,
      message: errorMessage,
    });
  }
}
