import { fetchTtsMp3, TtsAccent } from '../../vocabulary/helpers/tts.helper';

/** Giọng đọc cho nội dung khóa học. */
export const VOICES: Record<string, { lang: string; azure: string; name: string }> = {
  us: { lang: 'en', azure: 'en-US-JennyNeural', name: 'Anh Mỹ' },
  uk: { lang: 'en', azure: 'en-GB-SoniaNeural', name: 'Anh Anh' },
  zh: { lang: 'zh-Hans', azure: 'zh-CN-XiaoxiaoNeural', name: 'Phổ thông' },
};
export const defaultVoice = (lang: string) => (lang === 'zh-Hans' ? 'zh' : 'us');

const escapeXml = (text: string) => text.replace(/[<>&'"]/g, char => `&#${char.charCodeAt(0)};`);

async function azureTts(text: string, voice: string, speed: number): Promise<Buffer | null> {
  const { AZURE_SPEECH_KEY: key, AZURE_SPEECH_REGION: region } = process.env;
  if (!key || !region) return null;
  const name = VOICES[voice].azure;
  const response = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: 'POST',
    headers: {
      'Ocp-Apim-Subscription-Key': key,
      'Content-Type': 'application/ssml+xml',
      'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
      'User-Agent': 'lingoarena-api',
    },
    body: `<speak version='1.0' xml:lang='${name.slice(0, 5)}'><voice name='${name}'><prosody rate='${speed}'>${escapeXml(text)}</prosody></voice></speak>`,
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  if (!response?.ok) return null;
  return Buffer.from(await response.arrayBuffer());
}

/**
 * Ưu tiên Azure Speech nếu đã cấu hình, không thì dùng nguồn đọc sẵn có của v1.
 * Chỉ Azure chỉnh được tốc độ; nguồn cũ luôn đọc tốc độ thường.
 */
export async function synthesize(text: string, voice: string, speed = 1): Promise<Buffer> {
  return (await azureTts(text, voice, speed)) || fetchTtsMp3(text, voice as TtsAccent);
}
