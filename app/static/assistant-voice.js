(() => {
  const language = document.querySelector('#language');
  const question = document.querySelector('#question');
  const answer = document.querySelector('#answer');
  const input = document.querySelector('#voice-input');
  const read = document.querySelector('#read-answer');
  const stop = document.querySelector('#stop-reading');
  const auto = document.querySelector('#auto-read');
  const status = document.querySelector('#voice-status');
  const enableMic = document.querySelector('#enable-mic');
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const synthesis = window.speechSynthesis;
  const locales = {
    en: 'en-IN', hi: 'hi-IN', te: 'te-IN', English: 'en-IN', Hindi: 'hi-IN',
    Telugu: 'te-IN', Tamil: 'ta-IN', Kannada: 'kn-IN', Marathi: 'mr-IN',
    Bengali: 'bn-IN', Gujarati: 'gu-IN', Malayalam: 'ml-IN', Punjabi: 'pa-IN',
    Odia: 'or-IN', Assamese: 'as-IN', Urdu: 'ur-IN', Spanish: 'es-ES',
    French: 'fr-FR', Arabic: 'ar', Portuguese: 'pt-BR'
  };
  let recognition, speaking = 0;
  const localeInput = document.querySelector('#voice-locale');
  const voiceLanguage = document.querySelector('#voice-language');
  for (const option of language.options) voiceLanguage.add(new Option(option.textContent, option.value));
  const locale = (input = false) => {
    const override = localeInput.value.trim();
    if (override) {
      try { return new Intl.Locale(override).toString(); }
      catch { status.textContent = 'Invalid language code. Using the selected language.'; }
    }
    const selected = input && voiceLanguage.value ? voiceLanguage.value : language.value;
    return locales[selected] || navigator.language || 'en-IN';
  };
  function cancelReading() {
    speaking++;
    if (synthesis) synthesis.cancel();
    stop.disabled = true;
  }
  function speak(text) {
    if (!synthesis || !window.SpeechSynthesisUtterance || !text.trim()) return;
    cancelReading();
    const current = ++speaking;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale();
    const voices = synthesis.getVoices();
    const base = utterance.lang.split('-')[0].toLowerCase();
    const voice = voices.find(v => v.lang.toLowerCase() === utterance.lang.toLowerCase())
      || voices.find(v => v.lang.toLowerCase().split('-')[0] === base);
    if (voice) utterance.voice = voice;
    else if (voices.length) status.textContent = 'No matching installed voice found. Your browser may use a default voice.';
    utterance.onstart = () => { if (current === speaking) stop.disabled = false; };
    utterance.onend = () => { if (current === speaking) stop.disabled = true; };
    utterance.onerror = () => {
      if (current !== speaking) return;
      stop.disabled = true;
      status.textContent = 'Speech playback failed. Check your browser voice settings.';
    };
    stop.disabled = false;
    synthesis.speak(utterance);
  }
  if (!Recognition) {
    input.disabled = true;
    status.textContent = 'Voice input is unavailable in this browser. Type your question instead.';
  }
  if (!synthesis || !window.SpeechSynthesisUtterance) {
    read.disabled = true;
    auto.disabled = true;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    enableMic.disabled = true;
    status.textContent = 'Microphone access requires a supported browser and HTTPS.';
  }
  enableMic.addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) return;
    enableMic.disabled = true;
    status.textContent = 'Waiting for microphone permission…';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      status.textContent = 'Microphone permission granted. Select Speak question to begin.';
    } catch (error) {
      status.textContent = error.name === 'NotAllowedError'
        ? 'Microphone blocked. Open this site’s browser permissions and allow microphone access.'
        : 'Microphone unavailable. Check your device and browser microphone settings.';
    } finally {
      enableMic.disabled = false;
    }
  });
  input.addEventListener('click', () => {
    if (!Recognition) return;
    if (recognition) { recognition.stop(); return; }
    cancelReading();
    const session = new Recognition();
    recognition = session;
    session.lang = locale(true);
    session.continuous = false;
    session.interimResults = false;
    session.onstart = () => {
      input.textContent = 'Stop listening';
      status.textContent = 'Listening…';
    };
    session.onresult = event => {
      const transcript = Array.from(event.results).map(result => result[0].transcript).join(' ').trim();
      if (transcript) {
        question.value = (question.value.trim() + ' ' + transcript).trim().slice(0, question.maxLength);
        status.textContent = 'Question added. Review it before sending.';
      }
    };
    session.onerror = event => {
      status.textContent = event.error === 'not-allowed'
        ? 'Microphone permission was denied. Allow access in your browser or type your question.'
        : 'Voice input failed. Try again or type your question.';
    };
    session.onend = () => {
      if (recognition === session) recognition = undefined;
      input.textContent = '🎤 Speak question';
    };
    try { session.start(); } catch {
      recognition = undefined;
      status.textContent = 'Could not start the microphone. Type your question instead.';
    }
  });
  read.addEventListener('click', () => speak(answer.textContent));
  stop.addEventListener('click', cancelReading);
  document.addEventListener('verdant:answer', event => {
    read.disabled = !synthesis || !window.SpeechSynthesisUtterance || !String(event.detail || '').trim();
    if (auto.checked) speak(String(event.detail || ''));
  });
  document.querySelector('#chat-form').addEventListener('submit', () => {
    cancelReading();
    read.disabled = true;
  });
  function resetVoice() {
    cancelReading();
    if (recognition) { recognition.abort(); recognition = undefined; }
  }
  language.addEventListener('change', resetVoice);
  document.querySelector('#site-language')?.addEventListener('change', resetVoice);
  localeInput.addEventListener('change', resetVoice);
  voiceLanguage.addEventListener('change', resetVoice);
  window.addEventListener('pagehide', resetVoice);
})();
