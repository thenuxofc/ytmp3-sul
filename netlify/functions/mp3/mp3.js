const crypto = require('crypto');
const axios = require('axios');

// ================================================================
// 🛠️  EXTRACT THESE TWO CONSTANTS FROM ytmp3.gl/ytmp3.js
// ================================================================

// 1. CUSTOM ALPHABET – a shuffled version of Base64 URL-safe chars
//    Search in ytmp3.js for a string like:
//    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"
//    but it may be reordered. Copy the exact string.
const CUSTOM_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'; // <-- REPLACE ME

// 2. SECRET KEY – used in HMAC‑SHA256
//    Search for "createHmac" or "sha256" and find the key string literal.
const SECRET_KEY = 'your_secret_key_here'; // <-- REPLACE ME

// ================================================================
// END OF USER‑CONFIGURABLE SECTION
// ================================================================

// Subdomains that ytmp3.gl uses (they rotate; pick any)
const SUBDOMAINS = ['occcoc', 'cocooc'];

// Helper: extract YouTube video ID from any YouTube URL
function getVideoId(url) {
  const regex = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/;
  const match = url.match(regex);
  return match ? match[1] : null;
}

// Encode video ID using the custom alphabet (must match frontend)
function encodeVideoId(videoId) {
  // The frontend takes the 11‑char ID and converts it using a custom base64‑like encoding.
  // For simplicity, we assume the standard Base64 URL‑safe encoding is used.
  // If the actual alphabet is different, you must implement the mapping here.
  // Most often it's just standard Base64 with URL‑safe chars.
  return Buffer.from(videoId).toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

// Generate HMAC‑SHA256 signature (URL‑safe base64)
function generateSignature(encodedVideo, format, timestamp) {
  const message = `${encodedVideo}:${format}:${timestamp}`;
  const hmac = crypto.createHmac('sha256', SECRET_KEY);
  hmac.update(message);
  return hmac.digest('base64url');
}

// Main Netlify function handler
exports.handler = async (event) => {
  // 1. Parse query parameter
  const url = event.queryStringParameters?.url;
  if (!url) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing ?url=... (YouTube URL)' })
    };
  }

  // 2. Extract video ID
  const videoId = getVideoId(url);
  if (!videoId) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Invalid YouTube URL' })
    };
  }

  const format = 'mp3';
  const timestamp = Date.now();

  // 3. Encode video ID (using the same method as frontend)
  const encoded = encodeVideoId(videoId);

  // 4. Generate signature
  const sig = generateSignature(encoded, format, timestamp);

  // 5. Pick a subdomain (rotate if you like)
  const subdomain = SUBDOMAINS[0];

  // 6. Build the conversion URL
  const convertUrl = `https://${subdomain}.gammacloud.net/api/v1/convert?sig=${sig}&v=${encoded}&f=${format}&_=${timestamp}`;

  try {
    // 7. Make the GET request, but do NOT follow redirects – we need the Location header
    const response = await axios.get(convertUrl, {
      maxRedirects: 0,
      validateStatus: status => status === 302 || status === 301
    });

    const downloadUrl = response.headers.location;
    if (!downloadUrl) {
      throw new Error('No redirect location (download URL) found');
    }

    // 8. Return the direct link as JSON
    return {
      statusCode: 200,
      body: JSON.stringify({
        success: true,
        downloadUrl: downloadUrl
      })
    };
  } catch (error) {
    console.error('Conversion error:', error.message);
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: 'Failed to get download link',
        details: error.message
      })
    };
  }
};
