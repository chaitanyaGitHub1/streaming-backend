const axios = require('axios');

/**
 * Send OTP via MSG91.
 * Logs to console in dev mode (MSG91_ENABLED=false).
 */
async function sendOTP(phone, otp) {
  if (process.env.MSG91_ENABLED !== 'true') {
    console.log(`[SMS DEV] OTP for ${phone}: ${otp}`);
    return;
  }

  try {
    await axios.post('https://api.msg91.com/api/v5/otp', {
      template_id: process.env.MSG91_TEMPLATE_ID,
      mobile: phone,
      authkey: process.env.MSG91_AUTH_KEY,
      otp,
    });
    console.log(`[SMS] OTP sent to ${phone}`);
  } catch (err) {
    console.error('[SMS] Failed to send OTP:', err.response?.data || err.message);
    throw new Error('Failed to send OTP. Please try again.');
  }
}

module.exports = { sendOTP };
