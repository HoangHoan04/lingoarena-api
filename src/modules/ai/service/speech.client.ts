const LOCALE: Record<string, string> = { en: 'en-US', 'zh-Hans': 'zh-CN' };

export const isSpeechConfigured = () =>
  Boolean(process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION);

/** Tệp WAV PCM một kênh; Azure không nhận webm của trình duyệt. */
export const isWav = (audio?: Buffer | null) =>
  Boolean(
    audio &&
    audio.length > 44 &&
    audio.toString('ascii', 0, 4) === 'RIFF' &&
    audio.toString('ascii', 8, 12) === 'WAVE',
  );

/** Gửi âm thanh tới Azure Speech. Có `referenceText` thì chấm phát âm, không thì chỉ chép lời. */
export async function recognize(
  audio: Buffer,
  lang: string,
  referenceText?: string,
): Promise<any | null> {
  const headers: Record<string, string> = {
    'Ocp-Apim-Subscription-Key': process.env.AZURE_SPEECH_KEY,
    'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000',
    Accept: 'application/json',
  };
  if (referenceText) {
    headers['Pronunciation-Assessment'] = Buffer.from(
      JSON.stringify({
        ReferenceText: referenceText,
        GradingSystem: 'HundredMark',
        Granularity: 'Phoneme',
        Dimension: 'Comprehensive',
        EnableMiscue: 'True',
      }),
    ).toString('base64');
  }
  const host =
    process.env.AZURE_SPEECH_ENDPOINT ||
    `https://${process.env.AZURE_SPEECH_REGION}.stt.speech.microsoft.com`;
  try {
    const response = await fetch(
      `${host}/speech/recognition/conversation/cognitiveservices/v1?language=${LOCALE[lang] || 'en-US'}&format=detailed`,
      { method: 'POST', headers, body: new Uint8Array(audio), signal: AbortSignal.timeout(20000) },
    );
    if (!response.ok) {
      console.error(`[speech] Azure trả mã ${response.status}`);
      return null;
    }
    return await response.json();
  } catch (error: any) {
    console.error(`[speech] lỗi gọi Azure: ${error?.message || error}`);
    return null;
  }
}
