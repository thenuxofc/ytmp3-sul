const { ytmp3 } = require("iguro-ytdl");

exports.handler = async (event) => {
  const url = event.queryStringParameters?.url;
  if (!url) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing ?url=... (e.g. ?url=https://youtu.be/xxx)' })
    };
  }

  try {
    const result = await ytmp3(url);
    
    if (result.status && result.result?.url) {
      return {
        statusCode: 200,
        body: JSON.stringify({
          success: true,
          title: result.result.title,
          channel: result.result.channel,
          duration: result.result.duration,
          quality: result.result.quality,
          downloadUrl: result.result.url
        })
      };
    } else {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: result.error || 'Conversion failed' })
      };
    }
  } catch (error) {
    console.error('Error:', error.message);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Conversion failed', details: error.message })
    };
  }
};
