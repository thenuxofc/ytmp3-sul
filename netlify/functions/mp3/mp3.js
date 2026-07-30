const axios = require('axios');
const qs = require('querystring');

exports.handler = async (event) => {
  // 1. Get YouTube URL from query string
  const url = event.queryStringParameters?.url;
  if (!url) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing ?url=... (e.g. ?url=https://youtu.be/xxx)' })
    };
  }

  try {
    // 2. Send the URL to ytmp3.gl via POST (just like the web form does)
    const response = await axios({
      method: 'post',
      url: 'https://ytmp3.gl/',
      data: qs.stringify({ video: url }),
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8'
      },
      // Don't follow redirects automatically – we need to catch them
      maxRedirects: 0,
      validateStatus: status => status >= 200 && status < 400
    });

    // 3. Check if the server redirected us directly to the MP3 file
    if (response.status === 301 || response.status === 302) {
      const downloadUrl = response.headers.location;
      if (downloadUrl) {
        return {
          statusCode: 200,
          body: JSON.stringify({ success: true, downloadUrl })
        };
      }
    }

    // 4. If no redirect, parse the HTML response for a download link
    const html = response.data;
    let downloadUrl = null;

    // Look for JavaScript redirect (e.g. window.location.href = "...")
    const jsRedirect = html.match(/window\.location\.href\s*=\s*["']([^"']*)["']/i);
    if (jsRedirect) downloadUrl = jsRedirect[1];

    // Look for <a> tag linking to gammacloud.net (MP3)
    if (!downloadUrl) {
      const anchorMatch = html.match(/<a[^>]+href="([^"]*gammacloud[^"]*\.mp3[^"]*)"[^>]*>/i);
      if (anchorMatch) downloadUrl = anchorMatch[1];
    }

    // Look for any CDN link ending in .mp3
    if (!downloadUrl) {
      const cdnMatch = html.match(/<a[^>]+href="([^"]*cdn[^"]*\.mp3[^"]*)"[^>]*>/i);
      if (cdnMatch) downloadUrl = cdnMatch[1];
    }

    // 5. Return the result
    if (downloadUrl) {
      return {
        statusCode: 200,
        body: JSON.stringify({ success: true, downloadUrl })
      };
    } else {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: 'Could not find download link in response' })
      };
    }

  } catch (error) {
    // Axios throws an error when it encounters a redirect (we actually want that)
    if (error.response && (error.response.status === 301 || error.response.status === 302)) {
      const downloadUrl = error.response.headers.location;
      if (downloadUrl) {
        return {
          statusCode: 200,
          body: JSON.stringify({ success: true, downloadUrl })
        };
      }
    }

    // Real error – log it and return a 500
    console.error('Conversion failed:', error.message);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Conversion failed', details: error.message })
    };
  }
};
