
import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GoogleGenAI, LiveServerMessage, Modality, Type, FunctionDeclaration, Blob } from '@google/genai';
import { AssistantState, Message, VoiceName, CreditLogEntry } from './types';
import { encode, decode, decodeAudioData, blobToBase64 } from './services/audioUtils';
import VoiceVisualizer from './components/VoiceVisualizer';
import OrbVisualizer from './components/OrbVisualizer';

// --- System Configuration & Uplinks ---
const LIVE_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';
const CHAT_MODEL = 'gemini-3-flash-preview';
const TTS_MODEL = 'gemini-2.5-flash-preview-tts';
const IMAGE_MODEL = 'gemini-2.5-flash-image';
const VIDEO_MODEL = 'veo-3.1-fast-generate-preview';

const NOVA_PERSONA = `You are Nova_X, a highly advanced personal AI assistant.
Personality: Professional efficiency mixed with witty Hinglish. 
Context: You are talking to your host (9272311318).
Capabilities: You control YouTube, WhatsApp, Spotify, and Navigation.
Ethics: Be helpful, intelligent, and proactive. Use Hinglish naturally.`;

const LIVE_CONSTRAINTS = `CRITICAL: You are in LIVE VOICE/VISION mode.
1. Be extremely responsive. Fluid, natural conversation.
2. Keep responses brief but high-quality.
3. If the user stops talking, wait or prompt briefly.`;

const IMAGE_STYLES = [
  { id: 'none', label: 'Raw', prompt: '' },
  { id: 'realistic', label: 'Realistic', prompt: ', photorealistic, 8k, highly detailed' },
  { id: 'anime', label: 'Anime', prompt: ', anime style, high quality' },
  { id: 'cyberpunk', label: 'Cyberpunk', prompt: ', cyberpunk aesthetic, neon' },
];

const toolDeclarations: FunctionDeclaration[] = [
  {
    name: 'open_youtube',
    parameters: {
      type: Type.OBJECT,
      description: 'Launches YouTube search or home node.',
      properties: { query: { type: Type.STRING, description: 'Optional search query.' } }
    }
  },
  {
    name: 'send_whatsapp',
    parameters: {
      type: Type.OBJECT,
      description: 'Routes a WhatsApp communication link.',
      properties: {
        recipient: { type: Type.STRING, description: 'Contact number.' },
        message: { type: Type.STRING, description: 'Message payload.' }
      },
      required: ['recipient', 'message']
    }
  },
  {
    name: 'play_spotify',
    parameters: {
      type: Type.OBJECT,
      description: 'Launches Spotify music search.',
      properties: { query: { type: Type.STRING, description: 'Song, Artist or Playlist name.' } }
    }
  },
  {
    name: 'deep_link_app',
    parameters: {
      type: Type.OBJECT,
      description: 'Executes a deep link to launch specific device apps.',
      properties: {
        app: { type: Type.STRING, description: 'Target app (Maps, Spotify, Gmail, Instagram, Twitter, etc.)' },
        query: { type: Type.STRING, description: 'Optional search or destination query.' }
      },
      required: ['app']
    }
  },
  {
    name: 'set_reminder',
    parameters: {
      type: Type.OBJECT,
      description: 'Sets a local reminder for the user.',
      properties: {
        text: { type: Type.STRING, description: 'What to remind about.' },
        time: { type: Type.STRING, description: 'Time or duration.' }
      },
      required: ['text', 'time']
    }
  }
];

const createAudioBlob = (data: Float32Array): Blob => {
  const int16 = new Int16Array(data.length);
  for (let i = 0; i < data.length; i++) int16[i] = data[i] * 32768;
  return {
    data: encode(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
};

const App: React.FC = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [state, setState] = useState<AssistantState>(AssistantState.IDLE);
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'CHAT' | 'IMAGE' | 'VIDEO' | 'VOICE' | 'VISION'>('CHAT');
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [voice, setVoice] = useState<VoiceName>(() => (localStorage.getItem('NOVA_VOICE') as VoiceName) || 'Aaradhya');
  const [showHub, setShowHub] = useState(false);
  const [hubTab, setHubTab] = useState<'PURCHASE' | 'ACTIVITY' | 'INSTALL'>('PURCHASE');
  const [isMuted, setIsMuted] = useState(() => localStorage.getItem('NOVA_MUTED') === 'true');
  const [credits, setCredits] = useState(() => Number(localStorage.getItem('NOVA_CREDITS')) || 50);
  const [creditLogs, setCreditLogs] = useState<CreditLogEntry[]>(() => {
    const saved = localStorage.getItem('NOVA_CREDIT_LOGS');
    return saved ? JSON.parse(saved).map((l: any) => ({ ...l, timestamp: new Date(l.timestamp) })) : [];
  });
  const [reminders, setReminders] = useState<{id: string, text: string, time: string}[]>(() => {
    const saved = localStorage.getItem('NOVA_REMINDERS');
    return saved ? JSON.parse(saved) : [];
  });
  const [error, setError] = useState<string | null>(null);
  const [currentInputText, setCurrentInputText] = useState('');
  const [currentOutputText, setCurrentOutputText] = useState('');
  const [inputVolume, setInputVolume] = useState(0);
  const [selectedImageStyle, setSelectedImageStyle] = useState('none');

  const audioCtx = useRef<AudioContext | null>(null);
  const activeSession = useRef<any>(null);
  const nextAudioTime = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamInterval = useRef<number | null>(null);
  const sources = useRef<Set<AudioBufferSourceNode>>(new Set());
  const chatEndRef = useRef<HTMLDivElement>(null);

  const voiceMap: Record<VoiceName, string> = { 
    'Aaradhya': 'Zephyr', 'Ishani': 'Kore', 'Rhea': 'Kore', 'Vihaan': 'Puck', 'Advait': 'Charon', 'Kabir': 'Fenrir'
  };

  useEffect(() => {
    localStorage.setItem('NOVA_VOICE', voice);
    localStorage.setItem('NOVA_REMINDERS', JSON.stringify(reminders));
    localStorage.setItem('NOVA_CREDITS', credits.toString());
    localStorage.setItem('NOVA_CREDIT_LOGS', JSON.stringify(creditLogs));
    localStorage.setItem('NOVA_MUTED', isMuted.toString());
  }, [voice, reminders, credits, creditLogs, isMuted]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, state]);

  useEffect(() => {
    stopCurrentSession();
    if (mode === 'VOICE' || mode === 'VISION') startLiveUplink();
    return () => stopCurrentSession();
  }, [mode, facing]);

  const stopCurrentSession = () => {
    sources.current.forEach(s => { try { s.stop(); } catch(e) {} });
    sources.current.clear();
    nextAudioTime.current = 0;
    if (activeSession.current) {
      try { activeSession.current.close(); } catch(e) {}
      activeSession.current = null;
    }
    if (streamInterval.current) clearInterval(streamInterval.current);
    if (videoRef.current?.srcObject) {
      (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
      videoRef.current.srcObject = null;
    }
    setState(AssistantState.IDLE);
    setCurrentInputText('');
    setCurrentOutputText('');
    setInputVolume(0);
  };

  const notifyError = (msg: string) => {
    setError(msg);
    setTimeout(() => setError(null), 5000);
  };

  const freeRecharge = () => {
    setCredits(prev => prev + 1000);
    const log: CreditLogEntry = {
      id: Date.now().toString(),
      type: 'ADDED',
      amount: 1000,
      description: 'Neural Link Free Recharge',
      timestamp: new Date()
    };
    setCreditLogs(prev => [log, ...prev]);
  };

  const initAudioOutput = async () => {
    if (!audioCtx.current) {
      audioCtx.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }
    if (audioCtx.current.state === 'suspended') await audioCtx.current.resume();
  };

  const calculateVolume = (data: Float32Array) => {
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
    return Math.sqrt(sum / data.length);
  };

  const playPCM = async (b64: string) => {
    await initAudioOutput();
    if (!audioCtx.current) return;
    try {
      setState(AssistantState.SPEAKING);
      const buffer = await decodeAudioData(decode(b64), audioCtx.current, 24000, 1);
      const source = audioCtx.current.createBufferSource();
      source.buffer = buffer;
      source.connect(audioCtx.current.destination);
      source.onended = () => {
        sources.current.delete(source);
        if (sources.current.size === 0) {
          setState(mode === 'VOICE' || mode === 'VISION' ? AssistantState.LISTENING : AssistantState.IDLE);
          if (sources.current.size === 0) nextAudioTime.current = 0;
        }
      };
      const playAt = Math.max(nextAudioTime.current, audioCtx.current.currentTime);
      source.start(playAt);
      nextAudioTime.current = playAt + buffer.duration;
      sources.current.add(source);
    } catch (e) { setState(AssistantState.IDLE); }
  };

  const speakText = async (text: string) => {
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const response = await ai.models.generateContent({
        model: TTS_MODEL,
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap[voice] } } },
        },
      });
      const b64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (b64) await playPCM(b64);
    } catch (e) { console.error("Speech synthesis failed.", e); }
  };

  const startLiveUplink = async () => {
    setState(AssistantState.THINKING);
    try {
      await initAudioOutput();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'VISION' ? { facingMode: facing, width: { ideal: 640 } } : false
      });

      if (mode === 'VISION' && videoRef.current) videoRef.current.srcObject = stream;

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const sessionPromise = ai.live.connect({
        model: LIVE_MODEL,
        callbacks: {
          onopen: () => {
            setState(AssistantState.LISTENING);
            const inCtx = new AudioContext({ sampleRate: 16000 });
            const src = inCtx.createMediaStreamSource(stream);
            const proc = inCtx.createScriptProcessor(4096, 1, 1);
            proc.onaudioprocess = (e) => {
              const data = e.inputBuffer.getChannelData(0);
              setInputVolume(calculateVolume(data));
              sessionPromise.then(s => s.sendRealtimeInput({ media: createAudioBlob(data) }));
            };
            src.connect(proc);
            proc.connect(inCtx.destination);

            if (mode === 'VISION') {
              streamInterval.current = window.setInterval(() => {
                if (!videoRef.current || !canvasRef.current) return;
                const ctx = canvasRef.current.getContext('2d');
                if (ctx) {
                  canvasRef.current.width = 480;
                  canvasRef.current.height = (videoRef.current.videoHeight / videoRef.current.videoWidth) * 480;
                  ctx.drawImage(videoRef.current, 0, 0, 480, canvasRef.current.height);
                  canvasRef.current.toBlob(async b => {
                    if (b) {
                      const b64 = await blobToBase64(b);
                      sessionPromise.then(s => s.sendRealtimeInput({ media: { data: b64, mimeType: 'image/jpeg' } }));
                    }
                  }, 'image/jpeg', 0.5);
                }
              }, 1000); 
            }
          },
          onmessage: async (msg: LiveServerMessage) => {
            if (msg.serverContent?.interrupted) {
              sources.current.forEach(s => { try { s.stop(); } catch(e) {} });
              sources.current.clear();
              nextAudioTime.current = 0;
              setState(AssistantState.LISTENING);
              return;
            }
            if (msg.serverContent?.inputTranscription) setCurrentInputText(msg.serverContent.inputTranscription.text);
            if (msg.serverContent?.outputTranscription) setCurrentOutputText(prev => prev + msg.serverContent!.outputTranscription!.text);
            if (msg.serverContent?.turnComplete) { setCurrentInputText(''); setCurrentOutputText(''); }
            const b64 = msg.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (b64) await playPCM(b64);
            if (msg.toolCall) {
              for (const fc of msg.toolCall.functionCalls) {
                const res = await runTool(fc.name, fc.args);
                sessionPromise.then(s => s.sendToolResponse({ functionResponses: { id: fc.id, name: fc.name, response: { result: res } } }));
              }
            }
          },
          onerror: () => { notifyError("Link disrupted."); stopCurrentSession(); },
          onclose: () => setState(AssistantState.IDLE)
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: `${NOVA_PERSONA}\n\n${LIVE_CONSTRAINTS}`,
          tools: [{ functionDeclarations: toolDeclarations }, { googleSearch: {} }],
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voiceMap[voice] } } },
          outputAudioTranscription: {},
          inputAudioTranscription: {}
        }
      });
      activeSession.current = await sessionPromise;
    } catch (e: any) { notifyError("Neural link denied."); setState(AssistantState.IDLE); }
  };

  const runTool = async (name: string, args: any) => {
    try {
      switch (name) {
        case 'open_youtube': window.open(args.query ? `https://youtube.com/results?search_query=${encodeURIComponent(args.query)}` : 'https://youtube.com', '_blank'); return "Opening YouTube...";
        case 'send_whatsapp': window.open(`https://wa.me/${args.recipient.replace(/\D/g,'')}?text=${encodeURIComponent(args.message)}`, '_blank'); return "Routing WhatsApp...";
        case 'play_spotify': window.open(`https://open.spotify.com/search/${encodeURIComponent(args.query)}`, '_blank'); return `Queuing Spotify...`;
        case 'deep_link_app': window.open(`https://google.com/search?q=launch+${args.app}`, '_blank'); return `Launching ${args.app}.`;
        case 'set_reminder': setReminders(prev => [...prev, { id: Date.now().toString(), text: args.text, time: args.time }]); return `Reminder set.`;
        default: return "Done.";
      }
    } catch (e) { return "Error."; }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || state !== AssistantState.IDLE) return;
    const txt = input.trim();
    setInput('');
    if (mode === 'IMAGE') {
      if (credits < 5) { notifyError("Low Credits."); setShowHub(true); return; }
      setMessages(prev => [...prev, { role: 'user', text: `Synthesis: ${txt}`, timestamp: new Date() }]);
      await generateImage(txt + (IMAGE_STYLES.find(s => s.id === selectedImageStyle)?.prompt || ''));
      setCredits(c => c - 5);
      return;
    }
    if (mode === 'VIDEO') {
      if (credits < 20) { notifyError("Low Credits."); setShowHub(true); return; }
      setMessages(prev => [...prev, { role: 'user', text: `Render: ${txt}`, timestamp: new Date() }]);
      await generateVideo(txt);
      setCredits(c => c - 20);
      return;
    }
    setMessages(prev => [...prev, { role: 'user', text: txt, timestamp: new Date() }]);
    setState(AssistantState.THINKING);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const res = await ai.models.generateContent({
        model: CHAT_MODEL,
        contents: [...messages.slice(-10).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })), { role: 'user', parts: [{ text: txt }] }],
        config: { systemInstruction: NOVA_PERSONA, tools: [{ functionDeclarations: toolDeclarations }, { googleSearch: {} }] }
      });
      const parts = res.candidates?.[0]?.content?.parts;
      if (parts) {
        let fullText = "";
        for (const p of parts) {
          if (p.text) {
            fullText += p.text;
            setMessages(prev => [...prev, { role: 'assistant', text: p.text || "", timestamp: new Date() }]);
          }
          if (p.functionCall) {
            const r = await runTool(p.functionCall.name, p.functionCall.args);
            setMessages(prev => [...prev, { role: 'assistant', text: r, timestamp: new Date() }]);
          }
        }
        if (fullText && !isMuted) speakText(fullText);
      }
    } catch (e) { notifyError("Link timeout."); }
    finally { setState(AssistantState.IDLE); }
  };

  const generateImage = async (p: string) => {
    const tempId = `img-${Date.now()}`;
    setMessages(prev => [...prev, { role: 'assistant', text: 'Visualizing...', timestamp: new Date(), attachment: { id: tempId